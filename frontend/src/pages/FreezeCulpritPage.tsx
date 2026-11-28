import { Link } from 'react-router-dom';
import {
  AccountEnforcement,
  AccountIdentity,
  AccountMetrics,
  appliedActions,
  mainCulprit,
  riskScore,
} from '@/components/dashboard/AccountEnforcement';
import { useDashboard } from '@/components/dashboard/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyCase, PageHeading, Pending, RequestError } from '@/components/ui/WorkspaceUI';
import { useForensics } from '@/context/ForensicContext';
import { useCaseResource } from '@/hooks/useCaseResource';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { AccountNodeData, RecommendedAction, VerdictResponse } from '@/types/forensics';

const freeze = 'FULL_ACCOUNT_RESTRICTION';
const microLien = 'MICRO_LIEN_ONLY';

export default function FreezeCulpritPage() {
  const { activeCaseId, loading } = useForensics();
  const { openNewCase } = useDashboard();
  const overview = useCaseResource(activeCaseId, options => api.overview(activeCaseId!, options));
  const verdict = useCaseResource(activeCaseId, options => api.verdict(activeCaseId!, options));
  const noData = overview.data?.hasData === false || verdict.data?.hasData === false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Freeze & Culprit"
        description="Identify the main culprit, immediately freeze high-risk mules, protect innocent merchants, and review flagged accounts."
      />
      {!activeCaseId && (loading ? <Pending>Loading cases...</Pending> : <EmptyCase noCase onCreate={openNewCase} />)}
      {!noData && ((overview.loading && !overview.data) || (verdict.loading && !verdict.data)) && <Pending />}
      {overview.error && <RequestError message={overview.error} retry={overview.retry} />}
      {verdict.error && <RequestError message={verdict.error} retry={verdict.retry} />}
      {noData && <EmptyCase />}
      {overview.data?.hasData && verdict.data?.hasData && (
        <CaseAccounts key={verdict.data.caseId} verdict={verdict.data} refreshing={verdict.loading} />
      )}
    </div>
  );
}

function CaseAccounts({ verdict, refreshing }: { verdict: VerdictResponse; refreshing: boolean }) {
  const culprit = mainCulprit(verdict.accounts);
  const applied = appliedActions(verdict);

  const groups = {
    freeze: [] as AccountNodeData[],
    safeguard: [] as AccountNodeData[],
    investigate: [] as AccountNodeData[],
  };

  for (const account of verdict.accounts) {
    if (account.role === 'VICTIM' || account.accountId === culprit?.accountId) continue;
    const isFrozen =
      account.riskLevel === 'HIGH' ||
      account.role === 'SUSPECT_MULE' ||
      account.recommendedAction === freeze ||
      applied.get(account.accountId) === freeze;
    if (isFrozen) {
      groups.freeze.push(account);
    } else if (account.riskLevel === 'MEDIUM' && account.role !== 'INNOCENT_MERCHANT') {
      groups.investigate.push(account);
    } else {
      groups.safeguard.push(account);
    }
  }

  const columns = [
    {
      group: 'freeze' as const,
      title: 'Freeze Immediately',
      description: 'High-risk suspect mules requiring full debit freeze.',
      empty: culprit ? 'No additional accounts meet immediate freeze criteria.' : 'No accounts require immediate freeze.',
      accentClass: 'border-t-2 border-t-[#F32E35]',
      badgeVariant: 'destructive' as const,
    },
    {
      group: 'safeguard' as const,
      title: 'Common Man / Innocent',
      description: 'Protect legitimate balances; apply micro-lien only if tainted.',
      empty: 'No innocent / low-risk accounts in this case.',
      accentClass: 'border-t-2 border-t-[#10B981]',
      badgeVariant: 'emerald' as const,
    },
    {
      group: 'investigate' as const,
      title: 'Needs Further Investigation',
      description: 'Unverified downstream recipients or mixed-fund accounts.',
      empty: 'No accounts flagged for further investigation.',
      accentClass: 'border-t-2 border-t-[#F59E0B]',
      badgeVariant: 'amber' as const,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card className="border-t-2 border-t-[#F32E35]">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
          <div>
            <CardTitle>Main Culprit Identified</CardTitle>
            <CardDescription className="mt-1">
              Primary suspect account ranked by risk score and traceable tainted inflow.
            </CardDescription>
          </div>
          <Badge variant={culprit ? 'destructive' : 'secondary'}>
            {culprit ? 'Primary Suspect' : 'None'}
          </Badge>
        </CardHeader>
        <CardContent>
          {culprit ? (
            <div className="flex flex-col gap-4 rounded-md border border-zinc-200/12 bg-black/20 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="grid min-w-0 gap-3">
                <AccountIdentity account={culprit} />
                <AccountMetrics
                  values={[
                    ['Tainted received', money(culprit.taintedAmountReceived)],
                    ['Current balance', money(culprit.currentBalance)],
                    ['Risk score', riskScore(culprit)],
                  ]}
                />
                {culprit.explainableReasons.length > 0 && (
                  <ul className="reason-list text-xs text-zinc-300">
                    {culprit.explainableReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="shrink-0">
                <AccountEnforcement
                  account={culprit}
                  applied={applied.get(culprit.accountId)}
                  refreshing={refreshing}
                  actions={[freeze]}
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-zinc-400">No primary suspect identified in this case.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        {columns.map(({ group, title, description, empty, accentClass, badgeVariant }) => (
          <Card key={group} className={`flex min-w-0 flex-col ${accentClass}`}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-sm font-semibold">{title}</CardTitle>
                <Badge variant={badgeVariant} className="shrink-0 font-mono">
                  {groups[group].length}
                </Badge>
              </div>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent className="flex max-h-[540px] flex-col gap-3 overflow-y-auto pr-2">
              {groups[group].length ? (
                groups[group].map(account => (
                  <AccountReview
                    key={account.accountId}
                    account={account}
                    group={group}
                    applied={applied.get(account.accountId)}
                    refreshing={refreshing}
                  />
                ))
              ) : (
                <p className="py-4 text-xs text-zinc-400">{empty}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function AccountReview({
  account,
  group,
  applied,
  refreshing,
}: {
  account: AccountNodeData;
  group: 'freeze' | 'safeguard' | 'investigate';
  applied?: RecommendedAction;
  refreshing: boolean;
}) {
  const query = new URLSearchParams({ accountId: account.accountId });

  return (
    <article className="grid min-w-0 gap-3 rounded-md border border-zinc-200/12 bg-black/25 p-3.5">
      <AccountIdentity account={account} />
      <AccountMetrics
        values={
          group === 'safeguard'
            ? [
                ['Protected clean', money(Math.max(0, account.currentBalance - account.taintedAmountReceived))],
                ['Micro-lien', money(Math.min(account.taintedAmountReceived, account.currentBalance))],
                ['Risk score', riskScore(account)],
              ]
            : [
                ['Tainted received', money(account.taintedAmountReceived)],
                ['Current balance', money(account.currentBalance)],
                ['Risk score', riskScore(account)],
              ]
        }
      />
      {account.explainableReasons.length > 0 && (
        <ul className="reason-list text-xs text-zinc-300">
          {account.explainableReasons.map((reason, index) => (
            <li key={index}>{reason}</li>
          ))}
        </ul>
      )}
      {group === 'investigate' && (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/dashboard/network?${query}`}>Network Map</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to={`/dashboard/transactions?${query}`}>Transactions</Link>
          </Button>
        </div>
      )}
      <AccountEnforcement
        account={account}
        applied={applied}
        refreshing={refreshing}
        actions={group === 'safeguard' ? [microLien] : group === 'investigate' ? [freeze, microLien] : [freeze]}
      />
    </article>
  );
}
