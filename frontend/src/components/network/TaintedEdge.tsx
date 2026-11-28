import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react';
import type { Edge, EdgeProps } from '@xyflow/react';
import { money, number } from '../../lib/format';
import type { FlowEdgeData } from '../../types/forensics';

type EdgeData = FlowEdgeData & {
  lane: number;
  detourY?: number;
  sideBend?: number;
  hovered?: boolean;
  active?: boolean;
  unreached?: boolean;
  paused?: boolean;
  finished?: boolean;
} & Record<string, unknown>;

export type GraphFlowEdge = Edge<EdgeData, 'trail'>;

export const flowColor = (edge: FlowEdgeData) => edge.isTainted ? '#F32E35' : '#8294AE';
export const activeFlowColor = (edge: FlowEdgeData) => edge.isTainted ? '#FFD0D2' : '#D4EBFF';
export const flowDelta = (delta: number) =>
  Number.isFinite(delta) ? `${delta >= 0 ? '+' : ''}${number(delta)} min` : 'Time unavailable';

export function TaintedEdge({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  data, markerEnd, selected, interactionWidth }: EdgeProps<GraphFlowEdge>) {
  if (!data) return null;

  let [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  function cubic(control1X: number, control1Y: number, control2X: number, control2Y: number) {
    return [
      `M ${sourceX},${sourceY} C ${control1X},${control1Y} ${control2X},${control2Y} ${targetX},${targetY}`,
      (sourceX + 3 * control1X + 3 * control2X + targetX) / 8,
      (sourceY + 3 * control1Y + 3 * control2Y + targetY) / 8,
    ] as const;
  }
  if (source === target) {
    const y = sourceY - 86 - data.lane;
    [path, labelX, labelY] = cubic(sourceX + 64, y, targetX - 64, y);
  } else if (data.sideBend !== undefined) {
    const bend = data.sideBend + data.lane;
    [path, labelX, labelY] = cubic(sourceX + bend, sourceY, targetX + bend, targetY);
  } else if (data.detourY !== undefined) {
    const direction = Math.sign(targetX - sourceX);
    const sourceGap = sourceX + direction * 126;
    const targetGap = targetX - direction * 126;
    const y = data.detourY + data.lane;
    path = `M ${sourceX},${sourceY}
      C ${sourceGap},${sourceY} ${sourceGap},${y} ${sourceGap + direction * 20},${y}
      H ${targetGap - direction * 20}
      C ${targetGap},${y} ${targetGap},${targetY} ${targetX},${targetY}`;
    labelX = (sourceGap + targetGap) / 2;
    labelY = y;
  } else if (data.lane) {
    const spread = (targetX - sourceX) * 0.45;
    [path, labelX, labelY] = cubic(sourceX + spread, sourceY + data.lane, targetX - spread, targetY + data.lane);
  }

  const emphasized = Boolean(selected || data.hovered || data.active);
  const dimmed = data.unreached && !emphasized;
  const color = data.active ? activeFlowColor(data) : flowColor(data);

  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={interactionWidth}
        style={{
          stroke: color,
          strokeWidth: emphasized ? 2.5 : data.isTainted ? 1.8 : 1.25,
          opacity: dimmed ? 0.19 : emphasized ? 1 : data.isTainted ? 0.76 : 0.42,
        }} />
      {data.active && !data.finished && (
        <path d={path} pathLength={100} className="flow-traveller" data-paused={data.paused}
          style={{ stroke: color }} aria-hidden="true" />
      )}
      {(data.isTainted || emphasized) && (
        <EdgeLabelRenderer>
          <div className="flow-label mono" data-emphasized={emphasized} data-dimmed={dimmed} style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            borderColor: color,
          }}>
            <strong>{money(data.amount)}</strong>
            <span>{data.refId || 'No UTR'}</span>
            <span>{flowDelta(data.timeDeltaMinutes)}</span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
