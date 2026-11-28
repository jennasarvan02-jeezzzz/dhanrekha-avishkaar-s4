import { useEffect, useRef } from 'react';

export default function CursorFlowCanvas({ className = '' }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    void import('../lib/cursor-flow').then(({ startCursorFlow }) => {
      if (!disposed) stop = startCursorFlow(element);
    }).catch(() => {
      // The page content remains available if the browser cannot render WebGL.
    });
    return () => {
      disposed = true;
      stop?.();
    };
  }, []);

  return <canvas ref={canvas} className={`cursor-flow ${className}`} aria-hidden="true" />;
}
