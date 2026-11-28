import { useState } from 'react';
import { BankLogo } from '@/components/network/BankLogo';
import { Button } from '@/components/ui/button';
import { RiskTag } from '@/components/ui/WorkspaceUI';
import { useForensics } from '@/context/ForensicContext';
import { actionLabels, errorMessage, number } from '@/lib/format';
import type { AccountNodeData, RecommendedAction, VerdictResponse } from '@/types/forensics';

const freeze = 'FULL_ACCOUNT_RESTRICTION';
const microLien = 'MICRO_LIEN_ONLY';
type EnforcementAction = typeof freeze | typeof microLien;

export function mainCulprit(accounts: AccountNodeData[]) {
  const priority = (account: AccountNodeData) => Number(account.role === 'SUSPECT_MULE' || account.riskLevel === 'HIGH');
  return accounts.filter(account => account.role !== 'VICTIM' && (
    priority(account) || (account.role !== 'INNOCENT_MERCHANT' && account.riskLevel === 'MEDIUM')
  )).sort((a, b) => priority(b) - priority(a) || b.riskScore - a.riskScore ||
    b.taintedAmountReceived - a.taintedAmountReceived)[0];
}

export function appliedActions(verdict: VerdictResponse) {
  const actions = new Map<string, RecommendedAction>();
  const audit = verdict.auditLogs.toSorted((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  for (const entry of audit) actions.set(entry.accountId, entry.newAction);
  return actions;
}

export function AccountIdentity({ account }: { account: AccountNodeData }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <BankLogo bankName={account.bankName} accountId={account.accountId} className="size-10 shrink-0" />
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-zinc-100">{account.holderName || 'Account holder unknown'}</p>
        <p className="break-words text-xs text-zinc-400">
          {account.bankName || 'Bank undetermined'} · <span className="font-mono break-all">{account.accountId}</span>
        </p>
      </div>
      <RiskTag level={account.riskLevel} />
    </div>
  );
}

export function AccountMetrics({ values }: { values: Array<[string, string]> }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-zinc-400">{label}</dt>
          <dd className="font-mono text-sm font-semibold text-zinc-100">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const riskScore = (account: AccountNodeData) => `${number(account.riskScore)} / 100`;

export function AccountEnforcement({ account, applied, actions, freezeReason, refreshing }: {
  account: AccountNodeData;
  applied?: RecommendedAction;
  actions: EnforcementAction[];
  freezeReason?: string;
  refreshing: boolean;
}) {
  const { overrideAccountAction } = useForensics();
  const [pending, setPending] = useState<EnforcementAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function apply(action: EnforcementAction) {
    setPending(action);
    setError(null);
    try {
      const reason = action === freeze && freezeReason ? freezeReason : `${actionLabels[action]} initiated from Freeze & Culprit`;
      await overrideAccountAction(account.accountId, action, reason);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {applied === freeze ? <span className="tag tag-red">Frozen (Full Restriction)</span> :
          applied === microLien ? <span className="tag tag-neutral">Micro-Lien Applied</span> :
            <span className="text-xs text-zinc-400">Current recommendation · {actionLabels[account.recommendedAction]}</span>}
        {actions.filter(action => action !== applied).map(action => (
          <Button key={action} type="button" size="sm" variant={action === freeze ? 'default' : 'outline'}
            disabled={Boolean(pending) || refreshing} onClick={() => void apply(action)}>
            {pending === action ? 'Applying…' : action === freeze ? 'Freeze Immediately' : 'Apply Micro-Lien Only'}
          </Button>
        ))}
      </div>
      {error && <p className="text-xs text-[#FFA0A6]" role="alert">{error}</p>}
    </div>
  );
}
