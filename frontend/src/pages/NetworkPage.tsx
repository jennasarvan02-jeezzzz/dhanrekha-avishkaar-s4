import '@xyflow/react/dist/style.css';
import { Background, BackgroundVariant, Controls, getViewportForBounds, MarkerType, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react';
import { MousePointerClick, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDashboard } from '@/components/dashboard/DashboardLayout';
import { AccountNode, accountColor } from '@/components/network/AccountNode';
import type { GraphAccountNode } from '@/components/network/AccountNode';
import { HolderDetailDrawer } from '@/components/network/HolderDetailDrawer';
import { activeFlowColor, flowColor, flowDelta, TaintedEdge } from '@/components/network/TaintedEdge';
import type { GraphFlowEdge } from '@/components/network/TaintedEdge';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyCase, PageHeading, Pending, RequestError } from '@/components/ui/WorkspaceUI';
import { useForensics } from '@/context/ForensicContext';
import { useCaseResource } from '@/hooks/useCaseResource';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { NetworkGraphResponse, Transaction } from '@/types/forensics';

const nodeTypes = { account: AccountNode };
const edgeTypes = { trail: TaintedEdge };
const fitOptions = { padding: 0.28, minZoom: 0.035, maxZoom: 1.25 };
const hopDuration = 2000;

export default function NetworkPage() {
  const { activeCaseId, loading } = useForensics();
  const { openNewCase } = useDashboard();
  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Network Map"
        description="Click any bank logo node to inspect the account holder, balance, and risk indicators."
      />
      {activeCaseId ? (
        <CaseNetwork key={activeCaseId} caseId={activeCaseId} />
      ) : loading ? (
        <Pending>Loading cases...</Pending>
      ) : (
        <EmptyCase noCase onCreate={openNewCase} />
      )}
    </div>
  );
}

function CaseNetwork({ caseId }: { caseId: string }) {
  const [taintedOnly, setTaintedOnly] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const linkedAccount = params.get('accountId');
  const network = useCaseResource(
    JSON.stringify([caseId, taintedOnly]),
    options => api.network(caseId, taintedOnly, options),
  );
  const ledger = useCaseResource(caseId, options => api.transactions(caseId, {}, options));
  const accountId = selectedAccount ?? (network.data?.accounts.some(account => account.accountId === linkedAccount) ? linkedAccount : null);

  function closeAccount() {
    setSelectedAccount(null);
    if (linkedAccount) {
      const next = new URLSearchParams(params);
      next.delete('accountId');
      setParams(next, { replace: true });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented" role="group" aria-label="Network flow filter">
          <button
            type="button"
            aria-pressed={!taintedOnly}
            onClick={() => {
              setTaintedOnly(false);
              closeAccount();
            }}
          >
            All Flows
          </button>
          <button
            type="button"
            aria-pressed={taintedOnly}
            onClick={() => {
              setTaintedOnly(true);
              closeAccount();
            }}
          >
            Tainted Trail Only
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="secondary" className="gap-1.5 text-[11px] font-normal text-zinc-300">
            <MousePointerClick className="size-3.5 text-zinc-400" />
            Click a bank logo for details
          </Badge>
          <div className="hidden items-center gap-3 text-[11px] text-zinc-400 md:flex">
            <span className="flex items-center gap-1.5">
              <i className="size-2 rounded-full bg-[#3B82F6]" /> Victim
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2 rounded-full bg-[#F32E35]" /> High Risk
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2 rounded-full bg-[#F59E0B]" /> Medium
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2 rounded-full bg-[#10B981]" /> Merchant / Low
            </span>
          </div>
        </div>
      </div>

      {network.loading && !network.data && <Pending>Loading account network...</Pending>}
      {network.error && <RequestError message={network.error} retry={network.retry} />}
      {network.data && (
        !network.data.hasData ? (
          <EmptyCase />
        ) : network.data.nodes.length ? (
          <AccountMap
            key={String(taintedOnly)}
            data={network.data}
            transactions={ledger.data}
            ordering={ledger.loading && !ledger.data}
            selectedAccountId={accountId}
            onAccount={setSelectedAccount}
          />
        ) : (
          <div className="panel empty-state">
            <h2>{taintedOnly ? 'No tainted trail available' : 'No linked accounts available'}</h2>
            {taintedOnly && (
              <button className="button button-secondary" type="button" onClick={() => {
                setTaintedOnly(false);
                closeAccount();
              }}>
                Show All Flows
              </button>
            )}
          </div>
        )
      )}

      {accountId && (
        <HolderDetailDrawer
          key={accountId}
          caseId={caseId}
          accountId={accountId}
          onClose={closeAccount}
        />
      )}
    </div>
  );
}

function layoutAccounts(data: NetworkGraphResponse) {
  const layers = new Map<number, NetworkGraphResponse['nodes']>();
  for (const node of data.nodes) {
    const group = layers.get(node.data.layer);
    if (group) group.push(node);
    else layers.set(node.data.layer, [node]);
  }

  const neighbors = new Map<string, Set<string>>();
  for (const edge of data.edges) {
    for (const [id, other] of [[edge.source, edge.target], [edge.target, edge.source]]) {
      const group = neighbors.get(id);
      if (group) group.add(other);
      else neighbors.set(id, new Set([other]));
    }
  }

  const positions = new Map<string, { x: number; y: number }>();
  const columns = [...layers].sort(([a], [b]) => a - b);
  const horizontalGap = 460;
  const verticalGap = 240;
  for (const direction of [1, -1]) {
    const sweep = direction === 1 ? columns : columns.toReversed();
    for (const [layer, group] of sweep) {
      const x = layer * horizontalGap;
      const anchors = group.map((node, index) => {
        let sum = 0;
        let count = 0;
        for (const neighbor of neighbors.get(node.id) ?? []) {
          const position = positions.get(neighbor);
          if (position && (x - position.x) * direction > 0) {
            sum += position.y;
            count++;
          }
        }
        const originalY = (index - (group.length - 1) / 2) * verticalGap;
        return { node, center: count ? sum / count : positions.get(node.id)?.y ?? originalY };
      });
      anchors.sort((a, b) => a.center - b.center || (positions.get(a.node.id)?.y ?? 0) - (positions.get(b.node.id)?.y ?? 0));
      anchors.forEach(({ node }, index) => {
        positions.set(node.id, { x, y: (index - (group.length - 1) / 2) * verticalGap });
      });
    }
  }
  return positions;
}

function graphEdges(data: NetworkGraphResponse, positions: ReturnType<typeof layoutAccounts>): GraphFlowEdge[] {
  const pairs = new Map<string, NetworkGraphResponse['edges']>();
  for (const edge of data.edges) {
    if (!positions.has(edge.source) || !positions.has(edge.target)) continue;
    const pair = JSON.stringify([edge.source, edge.target]);
    const group = pairs.get(pair);
    if (group) group.push(edge);
    else pairs.set(pair, [edge]);
  }

  const columns = [...new Set([...positions.values()].map(position => position.x))].sort((a, b) => a - b);
  const columnIndex = new Map(columns.map((x, index) => [x, index]));
  let top = 0;
  let bottom = 0;
  for (const { y } of positions.values()) {
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  let upperDetour = top - 90;
  let lowerDetour = bottom + 160;
  const sideLanes = new Map<number, number>();
  const adjacentPairs = new Map<number, number>();
  for (const [{ source, target }] of pairs.values()) {
    const a = columnIndex.get(positions.get(source)!.x)!;
    const b = columnIndex.get(positions.get(target)!.x)!;
    if (Math.abs(a - b) === 1) {
      const column = Math.min(a, b);
      adjacentPairs.set(column, (adjacentPairs.get(column) ?? 0) + 1);
    }
  }
  const adjacentLanes = new Map<number, number>();
  const labelRows = new Map<number, number[]>();

  const routedEdges = [...pairs.values()].flatMap(group => {
    const { source, target } = group[0];
    const from = positions.get(source)!;
    const to = positions.get(target)!;
    const fromColumn = columnIndex.get(from.x)!;
    const toColumn = columnIndex.get(to.x)!;
    const span = toColumn - fromColumn;
    const column = Math.min(fromColumn, toColumn);
    const spacing = group.some(edge => edge.data.isTainted) ? 88 : 16;
    const parallelWidth = spacing * (group.length - 1) / 2;
    const returnsAlongPair = span !== 0 && pairs.has(JSON.stringify([target, source]));
    let detourY: number | undefined;
    let sideBend: number | undefined;
    let stagger = 0;

    if (Math.abs(span) > 1) {
      if (from.y + to.y <= 0) {
        detourY = upperDetour - parallelWidth;
        upperDetour = detourY - parallelWidth - spacing;
      } else {
        detourY = lowerDetour + parallelWidth;
        lowerDetour = detourY + parallelWidth + spacing;
      }
    } else if (span === 0 && source !== target) {
      const sideLane = sideLanes.get(from.x) ?? 0;
      const direction = from.y < to.y ? 1 : -1;
      sideBend = direction * (176 + (sideLane % 3) * 24);
      sideLanes.set(from.x, sideLane + 1);
    } else if (Math.abs(span) === 1 && (adjacentPairs.get(column) ?? 0) > 1) {
      const index = adjacentLanes.get(column) ?? 0;
      stagger = (index + column) % 2 === 0 ? -16 : 16;
      adjacentLanes.set(column, index + 1);
    }

    return group.map<GraphFlowEdge>((edge, index) => {
      let lane = index * spacing - parallelWidth;
      if (source === target) lane = index * spacing;
      else if (sideBend !== undefined) lane = Math.sign(sideBend) * index * spacing;
      else if (detourY === undefined && returnsAlongPair) lane += Math.sign(span) * (parallelWidth + 24);
      if (Math.abs(span) === 1) {
        lane += stagger;
        if (edge.data.isTainted) {
          const rows = labelRows.get(column) ?? [];
          const baseY = (from.y + to.y) / 2;
          let labelY = baseY + lane * 0.75;
          const direction = Math.sign(lane) || (index % 2 === 0 ? -1 : 1);
          while (rows.some(row => Math.abs(row - labelY) < 64)) labelY += direction * 64;
          rows.push(labelY);
          labelRows.set(column, rows);
          lane = (labelY - baseY) / 0.75;
        }
      }

      return {
        ...edge,
        data: { ...edge.data, lane, detourY, sideBend },
        type: 'trail',
        sourceHandle: span < 0 || (sideBend ?? 0) < 0 ? 'left' : 'right',
        targetHandle: span < 0 || (sideBend ?? 0) > 0 ? 'right' : 'left',
        animated: false,
        interactionWidth: 14,
        ariaLabel: `${edge.data.refId || 'Transfer'}, ${money(edge.data.amount)}, ${flowDelta(edge.data.timeDeltaMinutes)}`,
      };
    });
  });
  const byId = new Map(routedEdges.map(edge => [edge.id, edge]));
  return data.edges.flatMap(edge => byId.get(edge.id) ?? []);
}

function chronologicalHops(edges: GraphFlowEdge[], transactions: Transaction[] | null) {
  const key = (source: string, target: string, ref: string, amount: number) =>
    JSON.stringify([source.trim(), target.trim(), ref.trim().toUpperCase(), Math.round(amount * 100)]);

  const timestamps = new Map<string, { debits: number[]; credits: number[] }>();
  for (const tx of transactions ?? []) {
    if (!(tx.timestampMs > 0) || !Number.isFinite(tx.timestampMs)) continue;
    const id = key(tx.senderAccount, tx.receiverAccount, tx.refId, tx.debit || tx.credit);
    const matches = timestamps.get(id) ?? { debits: [], credits: [] };
    (tx.debit > 0 ? matches.debits : matches.credits).push(tx.timestampMs);
    timestamps.set(id, matches);
  }
  for (const { debits, credits } of timestamps.values()) {
    debits.sort((a, b) => a - b);
    credits.sort((a, b) => a - b);
  }

  const occurrences = new Map<string, number>();
  return edges.map(edge => {
    const id = key(edge.source, edge.target, edge.data!.refId, edge.data!.amount);
    const index = occurrences.get(id) ?? 0;
    const matches = timestamps.get(id);
    occurrences.set(id, index + 1);
    return { edge, timestamp: matches?.debits[index] ?? matches?.credits[index] ?? Infinity };
  }).sort((a, b) => {
    if (a.timestamp === b.timestamp) return 0;
    return a.timestamp < b.timestamp ? -1 : 1;
  }).map(({ edge }) => edge);
}

type Playback = { hops: GraphFlowEdge[]; index: number; status: 'playing' | 'paused' | 'finished' };

function PlaybackViewport({ hop, panel }: { hop?: GraphFlowEdge; panel: RefObject<HTMLDivElement | null> }) {
  const { fitView, getNodesBounds, getViewport, setViewport } = useReactFlow<GraphAccountNode, GraphFlowEdge>();
  const following = useRef(false);

  useEffect(() => {
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 230;
    if (!hop) {
      if (following.current) void fitView({ ...fitOptions, duration });
      following.current = false;
      return;
    }

    const container = panel.current;
    if (!container) return;
    const nodes = getNodesBounds([hop.source, hop.target]);
    const path = container.querySelector<SVGPathElement>(
      `.react-flow__edge[data-id="${CSS.escape(hop.id)}"] .react-flow__edge-path`,
    )?.getBBox() ?? nodes;
    const x = Math.min(nodes.x, path.x);
    const y = Math.min(nodes.y, path.y);
    const width = Math.max(nodes.x + nodes.width, path.x + path.width) - x;
    const height = Math.max(nodes.y + nodes.height, path.y + path.height) - y;
    const viewport = getViewport();
    const margin = 44;
    const visible = x * viewport.zoom + viewport.x >= margin && y * viewport.zoom + viewport.y >= margin &&
      (x + width) * viewport.zoom + viewport.x <= container.clientWidth - margin &&
      (y + height) * viewport.zoom + viewport.y <= container.clientHeight - margin;

    following.current = true;
    if (visible && viewport.zoom >= 0.5) return;
    const next = getViewportForBounds({ x, y, width, height }, container.clientWidth, container.clientHeight,
      fitOptions.minZoom, 1.05, 0.30);
    void setViewport(next, { duration });
  }, [fitView, getNodesBounds, getViewport, hop, panel, setViewport]);

  return null;
}

function AccountMap({
  data,
  transactions,
  ordering,
  selectedAccountId,
  onAccount,
}: {
  data: NetworkGraphResponse;
  transactions: Transaction[] | null;
  ordering: boolean;
  selectedAccountId: string | null;
  onAccount: (id: string) => void;
}) {
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);
  const [selectedEdges, setSelectedEdges] = useState<Set<string>>(() => new Set());
  const timeLeft = useRef(hopDuration);
  const panel = useRef<HTMLDivElement>(null);

  const positions = useMemo(() => layoutAccounts(data), [data]);
  const baseEdges = useMemo(() => graphEdges(data, positions), [data, positions]);
  const hops = useMemo(() => chronologicalHops(baseEdges, transactions), [baseEdges, transactions]);
  const current = playback?.hops === hops ? playback : null;
  const activeHop = current ? hops[current.index] : undefined;

  useEffect(() => {
    if (current?.status !== 'playing') return;

    const start = performance.now();
    const remaining = timeLeft.current;
    let completed = false;
    const timer = window.setTimeout(() => {
      completed = true;
      timeLeft.current = hopDuration;
      setPlayback(value => {
        if (value !== current) return value;
        return current.index < hops.length - 1
          ? { ...current, index: current.index + 1 }
          : { ...current, status: 'finished' };
      });
    }, remaining);

    return () => {
      window.clearTimeout(timer);
      if (!completed) timeLeft.current = Math.max(0, remaining - (performance.now() - start));
    };
  }, [current, hops.length]);

  function togglePlayback() {
    if (current?.status === 'playing') {
      setPlayback({ ...current, status: 'paused' });
    } else if (current?.status === 'paused') {
      setPlayback({ ...current, status: 'playing' });
    } else {
      timeLeft.current = hopDuration;
      setPlayback({ hops, index: 0, status: 'playing' });
    }
  }

  const nodes = useMemo<GraphAccountNode[]>(() => data.nodes.map(node => {
    const source = node.id === activeHop?.source;
    const target = node.id === activeHop?.target;
    const flow = current && activeHop && (source || target) ? {
      hopId: activeHop.id,
      role: source && target ? 'both' as const : source ? 'source' as const : 'target' as const,
      paused: current.status === 'paused',
      finished: current.status === 'finished',
    } : undefined;

    return {
      ...node,
      position: positions.get(node.id)!,
      data: { ...node.data, flow, selected: node.data.accountId === selectedAccountId, onInspect: onAccount },
      type: 'account',
    };
  }), [data.nodes, positions, activeHop, current, onAccount, selectedAccountId]);

  const edges = useMemo<GraphFlowEdge[]>(() => hops.map((edge, index) => {
    const active = edge.id === activeHop?.id;
    const hovered = edge.id === hoveredEdge;
    const selected = selectedEdges.has(edge.id);
    const edgeData = edge.data!;
    return {
      ...edge,
      selected,
      zIndex: active ? 3 : selected || hovered ? 2 : edgeData.isTainted ? 1 : 0,
      data: {
        ...edgeData,
        active,
        hovered,
        paused: current?.status === 'paused',
        finished: current?.status === 'finished',
        unreached: current ? index > current.index : false,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: active ? activeFlowColor(edgeData) : flowColor(edgeData),
        width: 13,
        height: 13,
      },
    };
  }), [hops, activeHop, current, hoveredEdge, selectedEdges]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flow-toolbar glass-surface" role="group" aria-label="Flow playback">
        <div className="flow-toolbar-actions">
          <button className="button button-neutral button-small" type="button"
            disabled={ordering || !hops.length} onClick={togglePlayback}>
            {current?.status === 'playing' ? <><Pause size={15} aria-hidden /> Pause</> : <><Play size={15} aria-hidden /> Play</>}
          </button>
          <button className="button button-secondary button-small" type="button"
            disabled={!current} onClick={() => setPlayback(null)}>
            <RotateCcw size={14} aria-hidden /> Reset
          </button>
        </div>
        <p className="flow-step mono" role="status" aria-atomic="true">
          {current && activeHop?.data ? (
            <>
              <strong>Hop {current.index + 1} / {hops.length}</strong>
              <span>{activeHop.data.refId ? `UTR ${activeHop.data.refId}` : 'No UTR'}</span>
              <span>{money(activeHop.data.amount)}</span>
              <span>{flowDelta(activeHop.data.timeDeltaMinutes)}</span>
              {current.status === 'paused' && <span>Paused</span>}
              {current.status === 'finished' && <span>Complete</span>}
            </>
          ) : (
            <span>{ordering ? 'Loading transaction order…' : hops.length ? `${hops.length} ${hops.length === 1 ? 'hop' : 'hops'}` : 'No transaction hops'}</span>
          )}
        </p>
      </div>
      <Card ref={panel} className="network-panel overflow-hidden border-zinc-200/12 bg-[#09080D] p-0"
        style={{ '--hop-duration': `${hopDuration}ms` } as CSSProperties} aria-label="Interactive network map">
        <ReactFlow<GraphAccountNode, GraphFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          deleteKeyCode={null}
          onEdgeMouseEnter={(_, edge) => setHoveredEdge(edge.id)}
          onEdgeMouseLeave={(_, edge) => setHoveredEdge(value => value === edge.id ? null : value)}
          onEdgesChange={changes => {
            const selection = changes.getByType('select');
            if (!selection.length) return;
            setSelectedEdges(previous => {
              const next = new Set(previous);
              for (const change of selection) {
                if (change.selected) next.add(change.id);
                else next.delete(change.id);
              }
              return next;
            });
          }}
          className="dark"
          fitView
          fitViewOptions={fitOptions}
          minZoom={fitOptions.minZoom}
          maxZoom={2.5}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.25} color="#1E1D2B" bgColor="#09080D" />
          <Controls showInteractive={false} />
          <PlaybackViewport hop={activeHop} panel={panel} />
          <MiniMap<GraphAccountNode>
            nodeColor={node => accountColor(node.data)}
            nodeBorderRadius={4}
            pannable
            zoomable
          />
        </ReactFlow>
      </Card>
    </div>
  );
}
