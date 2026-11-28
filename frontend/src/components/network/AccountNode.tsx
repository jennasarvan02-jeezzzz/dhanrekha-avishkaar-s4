import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { CSSProperties } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { roleLabels } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AccountNodeData } from '@/types/forensics';
import { BankLogo, detectBankCode } from './BankLogo';

type AccountGraphData = AccountNodeData & {
  selected?: boolean;
  flow?: { hopId: string; role: 'source' | 'target' | 'both'; paused: boolean; finished: boolean };
  onInspect: (accountId: string) => void;
} & Record<string, unknown>;

export type GraphAccountNode = Node<AccountGraphData, 'account'>;

export const accountColor = (account: AccountNodeData) =>
  account.role === 'VICTIM'
    ? '#3B82F6'
    : { HIGH: '#F32E35', MEDIUM: '#F59E0B', LOW: '#10B981' }[account.riskLevel];

function compactAccountTag(accountId: string): string {
  const clean = accountId.trim();
  if (clean.length <= 4) return clean;
  return `••${clean.slice(-4)}`;
}

export function AccountNode({ data }: NodeProps<GraphAccountNode>) {
  const accent = accountColor(data);
  const { label: bankLabel } = detectBankCode(data.bankName, data.accountId);
  const accountTag = compactAccountTag(data.accountId);
  const isSelected = Boolean(data.selected);

  return (
    <div className="account-node" style={{ '--account-accent': accent } as CSSProperties}>
      <Handle id="left" type="target" position={Position.Left} isConnectable={false} />
      <Handle id="right" type="target" position={Position.Right} isConnectable={false} />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => data.onInspect(data.accountId)}
            aria-label={`Inspect ${bankLabel} account ${accountTag}`}
            className={cn('account-medallion nodrag nopan', isSelected && 'account-medallion-selected')}
          >
            {data.flow && (
              <span key={data.flow.hopId} aria-hidden="true" className="account-flow-pulse"
                data-role={data.flow.role} data-paused={data.flow.paused} data-finished={data.flow.finished} />
            )}
            <BankLogo bankName={data.bankName} accountId={data.accountId} className="relative size-10" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">{bankLabel}</TooltipContent>
      </Tooltip>

      <div className="mt-2 flex flex-col items-center gap-0.5 text-center">
        <span className="max-w-[148px] truncate rounded-[4px] border border-zinc-200/12 bg-[#111018]/90 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-tight text-zinc-100">
          {bankLabel} · {accountTag}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: accent }}>
          {roleLabels[data.role]}
        </span>
      </div>

      <Handle id="left" type="source" position={Position.Left} isConnectable={false} />
      <Handle id="right" type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}
