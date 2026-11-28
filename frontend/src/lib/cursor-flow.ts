import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, LineSegments, OrthographicCamera,
  Points, Scene, ShaderMaterial, Vector2, WebGLRenderer,
} from 'three';

const capacity = 240;
const maxLinks = capacity * 8;

interface Node {
  x: number;
  y: number;
  phase: number;
  speed: number;
  size: number;
  tint: number;
}

function makeNodes(width: number, height: number, step: number): Node[] {
  let seed = 1429;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const columns = Math.ceil(width / step) + 1;
  const rows = Math.ceil(height / step) + 1;
  return Array.from({ length: Math.min(columns * rows, capacity) }, (_, index) => ({
    x: (index % columns + (random() - 0.5) * 1.24) * step,
    y: (Math.floor(index / columns) + (random() - 0.5) * 1.24) * step,
    phase: random() * Math.PI * 2,
    speed: 0.16 + random() * 0.22,
    size: 2.4 + random() * 2.6,
    tint: index % 7 === 3 ? 1 : random() * 0.36,
  }));
}

const tintShader = [
  'vec3 tint(float value) {',
  '  vec3 blue = mix(vec3(0.145, 0.388, 0.922), vec3(0.231, 0.51, 0.965), value);',
  '  return mix(blue, vec3(0.953, 0.18, 0.208), step(0.9, value) * 0.85);',
  '}',
].join('\n');

export function startCursorFlow(canvas: HTMLCanvasElement) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    return;
  }
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, 1, 0.1, 10);
  camera.position.z = 1;

  const pointPositions = new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
  const pointSize = new BufferAttribute(new Float32Array(capacity), 1);
  const pointTint = new BufferAttribute(new Float32Array(capacity), 1);
  const pointGeometry = new BufferGeometry();
  pointGeometry.setAttribute('position', pointPositions);
  pointGeometry.setAttribute('aSize', pointSize);
  pointGeometry.setAttribute('aTint', pointTint);
  const pointMaterial = new ShaderMaterial({
    vertexShader: [
      'uniform float pixelRatio;',
      'attribute float aSize;',
      'attribute float aTint;',
      'varying float vTint;',
      'void main() {',
      '  vTint = aTint;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '  gl_PointSize = aSize * pixelRatio * 16.0;',
      '}',
    ].join('\n'),
    fragmentShader: [
      'varying float vTint;', tintShader,
      'void main() {',
      '  float radius = length(gl_PointCoord - vec2(0.5));',
      '  float crimson = step(0.9, vTint);',
      '  float core = (1.0 - smoothstep(0.23, 0.5, radius * 16.0)) * mix(0.68, 0.48, crimson);',
      '  float halo = (1.0 - smoothstep(0.0, 0.5, radius)) * mix(0.19, 0.13, crimson);',
      '  gl_FragColor = vec4(tint(vTint), core + halo);',
      '}',
    ].join('\n'),
    uniforms: { pixelRatio: { value: 1 } },
    transparent: true,
    depthWrite: false,
  });
  const points = new Points(pointGeometry, pointMaterial);
  points.frustumCulled = false;
  points.renderOrder = 1;
  scene.add(points);

  const linePositions = new BufferAttribute(new Float32Array(maxLinks * 6), 3).setUsage(DynamicDrawUsage);
  const lineAlpha = new BufferAttribute(new Float32Array(maxLinks * 2), 1).setUsage(DynamicDrawUsage);
  const lineTint = new BufferAttribute(new Float32Array(maxLinks * 2), 1);
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute('position', linePositions);
  lineGeometry.setAttribute('aAlpha', lineAlpha);
  lineGeometry.setAttribute('aTint', lineTint);
  const lineMaterial = new ShaderMaterial({
    vertexShader: [
      'attribute float aAlpha;',
      'attribute float aTint;',
      'varying float vAlpha;',
      'varying float vTint;',
      'void main() {',
      '  vAlpha = aAlpha;',
      '  vTint = aTint;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'varying float vAlpha;', 'varying float vTint;', tintShader,
      'void main() { gl_FragColor = vec4(tint(vTint), vAlpha); }',
    ].join('\n'),
    transparent: true,
    depthWrite: false,
  });
  const lines = new LineSegments(lineGeometry, lineMaterial);
  lines.frustumCulled = false;
  scene.add(lines);

  const pointer = new Vector2();
  const dampedPointer = new Vector2();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let nodes: Node[] = [];
  let links: [number, number][] = [];
  let extent = 0;
  let viewportWidth = 0;
  let viewportHeight = 0;
  let pointerPresent = false;
  let strength = 0;
  let elapsed = 0;
  let lastTime = 0;

  function draw() {
    const coordinates = pointPositions.array;
    nodes.forEach((node, index) => {
      const phase = elapsed * node.speed + node.phase;
      const px = node.x + Math.cos(phase) * 14 + Math.sin(phase * 0.67) * 4;
      const py = node.y + Math.sin(phase) * 18 + Math.cos(phase * 0.73) * 5;
      const dx = dampedPointer.x - px;
      const dy = dampedPointer.y - py;
      const pull = Math.exp(-(dx * dx + dy * dy) / 48000) * strength * 0.20;
      pointPositions.setXYZ(index, px + dx * pull, py + dy * pull, 0);
    });

    links.forEach(([a, b], index) => {
      const ax = coordinates[a * 3];
      const ay = coordinates[a * 3 + 1];
      const bx = coordinates[b * 3];
      const by = coordinates[b * 3 + 1];
      const opacity = Math.max(0, 1 - Math.hypot(ax - bx, ay - by) / extent) *
        (lineTint.array[index * 2] > 0.9 ? 0.46 : 0.68);
      linePositions.setXYZ(index * 2, ax, ay, 0);
      linePositions.setXYZ(index * 2 + 1, bx, by, 0);
      lineAlpha.setX(index * 2, opacity);
      lineAlpha.setX(index * 2 + 1, opacity);
    });
    pointPositions.needsUpdate = true;
    linePositions.needsUpdate = true;
    lineAlpha.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function tick(time: number) {
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
    lastTime = time;
    elapsed += dt;
    const positionDamping = -Math.expm1(-dt * 4.8);
    const presenceDamping = -Math.expm1(-dt * 3.2);
    dampedPointer.lerp(pointer, positionDamping);
    strength += (Number(pointerPresent) - strength) * presenceDamping;
    draw();
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    viewportWidth = width;
    viewportHeight = height;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    const step = Math.max(82, Math.sqrt(width * height / 150), width / 36, height / 28);
    extent = step * 1.72;
    nodes = makeNodes(width, height, step);
    links = [];
    nodes.forEach((node, index) => {
      pointSize.setX(index, node.size);
      pointTint.setX(index, node.tint);
      for (let next = index + 1; next < nodes.length && links.length < maxLinks; next++) {
        const other = nodes[next];
        if (Math.hypot(node.x - other.x, node.y - other.y) > extent + 20) continue;
        const offset = links.length * 2;
        const crimson = (index * 13 + next * 7) % 100 < 14;
        lineTint.setX(offset, crimson ? 1 : Math.min(node.tint, 0.36));
        lineTint.setX(offset + 1, crimson ? 1 : Math.min(other.tint, 0.36));
        links.push([index, next]);
      }
    });
    pointSize.needsUpdate = true;
    pointTint.needsUpdate = true;
    lineTint.needsUpdate = true;
    pointGeometry.setDrawRange(0, nodes.length);
    lineGeometry.setDrawRange(0, links.length * 2);
    camera.right = width;
    camera.bottom = height;
    camera.updateProjectionMatrix();
    pointMaterial.uniforms.pixelRatio.value = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    draw();
  }

  function move(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    const { clientX: x, clientY: y } = event;
    pointerPresent = x >= 0 && x <= viewportWidth && y >= 0 && y <= viewportHeight;
    if (pointerPresent) {
      pointer.set(x, y);
      if (strength < 0.005) dampedPointer.copy(pointer);
    }
  }

  function leave() { pointerPresent = false; }

  function updateMotion() {
    lastTime = 0;
    if (document.hidden) leave();
    if (reducedMotion.matches) {
      strength = 0;
      renderer.setAnimationLoop(null);
      draw();
    } else {
      renderer.setAnimationLoop(document.hidden ? null : tick);
    }
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointercancel', leave);
  window.addEventListener('blur', leave);
  document.documentElement.addEventListener('pointerleave', leave);
  document.addEventListener('visibilitychange', updateMotion);
  reducedMotion.addEventListener('change', updateMotion);
  resize();
  updateMotion();

  return () => {
    observer.disconnect();
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointercancel', leave);
    window.removeEventListener('blur', leave);
    document.documentElement.removeEventListener('pointerleave', leave);
    document.removeEventListener('visibilitychange', updateMotion);
    reducedMotion.removeEventListener('change', updateMotion);
    renderer.setAnimationLoop(null);
    pointGeometry.dispose();
    pointMaterial.dispose();
    lineGeometry.dispose();
    lineMaterial.dispose();
    renderer.dispose();
  };
}
