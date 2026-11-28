import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Progress } from '@/components/ui/progress';
import { AccountMetrics } from '@/components/dashboard/AccountEnforcement';
import { useDashboard } from '@/components/dashboard/DashboardLayout';
import { EmptyCase, PageHeading, Pending, RequestError } from '@/components/ui/WorkspaceUI';
import { useForensics } from '@/context/ForensicContext';
import { useCaseResource } from '@/hooks/useCaseResource';
import { api } from '@/lib/api';
import { minutes, money, number } from '@/lib/format';
import type { AccountNodeData, CaseAnalyticsResponse, CaseOverviewResponse } from '@/types/forensics';

const velocityConfig = {
  avgDeltaMinutes: { label: 'Avg Hop Delta (min)', color: '#D4D4D8' },
} satisfies ChartConfig;

const balanceConfig = {
  taintedAmount: { label: 'Tainted', color: '#F32E35' },
  cleanBalance: { label: 'Clean', color: '#10B981' },
} satisfies ChartConfig;

export default function AnalyticsPage() {
  const { activeCaseId, loading } = useForensics();
  const { openNewCase } = useDashboard();
  const analytics = useCaseResource(activeCaseId, options => api.analytics(activeCaseId!, options));
  const overview = useCaseResource(activeCaseId, options => api.overview(activeCaseId!, options));
  const verdict = useCaseResource(activeCaseId, options => api.verdict(activeCaseId!, options));

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Forensic Statistics"
        description="Disputed fund splits, hop velocity per layer, and tainted vs. clean balance separation."
      />
      {!activeCaseId && (loading ? <Pending>Loading cases...</Pending> : <EmptyCase noCase onCreate={openNewCase} />)}
      {analytics.data?.hasData && (
        overview.loading && !overview.data ? (
          <Pending>Calculating estimated recovery...</Pending>
        ) : (
          <RecoverySummary analytics={analytics.data} overview={overview.data} />
        )
      )}
      {analytics.data?.hasData && overview.error && <RequestError message={overview.error} retry={overview.retry} />}
      {analytics.data?.hasData && verdict.loading && !verdict.data && <Pending>Estimating action recovery...</Pending>}
      {analytics.data?.hasData && verdict.error && <RequestError message={verdict.error} retry={verdict.retry} />}
      {analytics.data?.hasData && overview.data?.hasData && verdict.data?.hasData && (
        <ActionRecovery accounts={verdict.data.accounts} disputedAmount={overview.data.totalDisputedAmount} />
      )}
      {analytics.loading && !analytics.data && <Pending />}
      {analytics.error && <RequestError message={analytics.error} retry={analytics.retry} />}
      {analytics.data && (
        analytics.data.hasData ? (
          <div className="flex flex-col gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <FundSplit items={analytics.data.fundSplitStats} />
              <HopVelocity items={analytics.data.hopVelocityStats} />
            </div>
            <Balances items={analytics.data.taintedVsCleanStats} />
          </div>
        ) : (
          <EmptyCase />
        )
      )}
    </div>
  );
}

function ActionRecovery({ accounts, disputedAmount }: { accounts: AccountNodeData[]; disputedAmount: number | null }) {
  const totals = {
    FULL_ACCOUNT_RESTRICTION: { count: 0, recoverable: 0, tainted: 0, clean: 0 },
    MICRO_LIEN_ONLY: { count: 0, recoverable: 0, tainted: 0, clean: 0 },
    NO_ACTION: { count: 0, recoverable: 0, tainted: 0, clean: 0 },
  };
  for (const account of accounts) {
    if (account.role === 'VICTIM') continue;
    const group = totals[account.recommendedAction];
    group.count++;
    group.recoverable += Math.min(account.taintedAmountReceived, account.currentBalance);
    group.tainted += account.taintedAmountReceived;
    group.clean += Math.max(0, account.currentBalance - account.taintedAmountReceived);
  }
  const { FULL_ACCOUNT_RESTRICTION: freeze, MICRO_LIEN_ONLY: lien, NO_ACTION: pending } = totals;
  const recoverable = freeze.recoverable + lien.recoverable;
  const share = disputedAmount && disputedAmount > 0 ? `${number(100 * recoverable / disputedAmount)}%` : '—';
  const groups: Array<{ title: string; values: Array<[string, string]> }> = [
    { title: 'Immediate Freeze', values: [
      ['Accounts', number(freeze.count)], ['Trapped / recoverable', money(freeze.recoverable)], ['Total tainted received', money(freeze.tainted)],
    ] },
    { title: 'Proportionate Micro-Lien', values: [
      ['Accounts', number(lien.count)], ['Recoverable disputed', money(lien.recoverable)], ['Protected clean balance', money(lien.clean)],
    ] },
    { title: 'Pending Review / No Action', values: [
      ['Accounts', number(pending.count)], ['Total tainted received', money(pending.tainted)],
    ] },
    { title: 'Total Actionable Recovery', values: [['Estimated recoverable', money(recoverable)], ['Share of disputed amount', share]] },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Estimated Action Recovery</CardTitle>
        <CardDescription>Balance-based estimates for the current case actions.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        {groups.map(({ title, values }) => (
          <div key={title} className="grid content-start gap-3 rounded-md border border-zinc-200/10 p-4">
            <h4 className="text-sm font-semibold">{title}</h4>
            <AccountMetrics values={values} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

const recoveryWindows = [
  { maxMinutes: 15, name: 'Golden Hour', factor: 0.90 },
  { maxMinutes: 60, name: 'Rapid Window', factor: 0.70 },
  { maxMinutes: 180, name: 'Mid Window', factor: 0.45 },
  { maxMinutes: Infinity, name: 'Delayed Window', factor: 0.25 },
];

function RecoverySummary({ analytics, overview }: {
  analytics: CaseAnalyticsResponse;
  overview: CaseOverviewResponse | null;
}) {
  const totalDisputed = overview?.totalDisputedAmount ??
    analytics.fundSplitStats.reduce((total, item) => total + item.taintedAmountReceived, 0);
  const heldRecoverable = analytics.taintedVsCleanStats.reduce(
    (total, item) => total + Math.max(0, Math.min(item.taintedAmount, item.currentBalance)),
    0,
  );

  const timedHops = analytics.hopVelocityStats.filter(item => item.hopCount > 0 && Number.isFinite(item.avgDeltaMinutes));
  const hopCount = timedHops.reduce((total, item) => total + item.hopCount, 0);
  const trailMinutes = overview?.overallTrailVelocityMinutes ?? (hopCount > 0
    ? timedHops.reduce((total, item) => total + item.avgDeltaMinutes * item.hopCount, 0) / hopCount
    : null);
  const timeWindow = trailMinutes === null ? undefined : recoveryWindows.find(window => trailMinutes <= window.maxMinutes);
  const timeEstimate = totalDisputed * (timeWindow?.factor ?? 0);
  const estimate = timeWindow
    ? Math.round(heldRecoverable > 0 ? Math.max(heldRecoverable, timeEstimate * 0.5) : timeEstimate)
    : heldRecoverable;
  const recoverable = Math.max(0, Math.min(totalDisputed, estimate));
  const percent = totalDisputed > 0 ? recoverable / totalDisputed * 100 : 0;

  return (
    <dl className="recovery-summary glass-surface" aria-label="Recovery summary">
      <div>
        <dt>Estimated Recovery</dt>
        <dd className="mono">{money(recoverable)} <span>{number(percent)}%</span></dd>
      </div>
      <div>
        <dt>Trail Time Window</dt>
        <dd className="mono">{timeWindow ? `${minutes(trailMinutes)} · ${timeWindow.name}` : 'No timed hops'}</dd>
      </div>
      <div>
        <dt>Traceable Balance Held</dt>
        <dd className="mono">{money(heldRecoverable)}</dd>
      </div>
    </dl>
  );
}

function FundSplit({ items }: { items: CaseAnalyticsResponse['fundSplitStats'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Disputed Fund Split</CardTitle>
        <CardDescription>Share of traced disputed funds received across accounts</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {items.length ? (
          items.map(item => (
            <div key={item.accountId} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {item.holderName || item.bankName || 'Account'}
                  </p>
                  <p className="truncate font-mono text-[11px] text-zinc-400">
                    {item.accountId} · L{item.layer}
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono tabular-nums">
                  <p className="text-xs font-semibold text-zinc-100">{money(item.taintedAmountReceived)}</p>
                  <p className="text-[11px] text-zinc-400">{number(item.sharePercent)}%</p>
                </div>
              </div>
              <Progress
                value={item.sharePercent}
                aria-label={`${item.accountId} disputed share`}
                indicatorClassName="bg-gradient-to-r from-zinc-400 to-zinc-100"
              />
            </div>
          ))
        ) : (
          <p className="text-xs text-zinc-400">No disputed fund splits were recorded.</p>
        )}
      </CardContent>
    </Card>
  );
}

function HopVelocity({ items }: { items: CaseAnalyticsResponse['hopVelocityStats'] }) {
  const stats = [...items].sort((a, b) => a.layer - b.layer).map(item => ({
    ...item,
    layerLabel: `L${item.layer}`,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Hop Velocity per Layer</CardTitle>
        <CardDescription>Average time delta in minutes between incoming credit and outgoing transfer</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {stats.length ? (
          <>
            <ChartContainer config={velocityConfig} className="h-52 w-full">
              <AreaChart data={stats} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="silverHopFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D4D4D8" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#D4D4D8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="layerLabel" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis tickLine={false} axisLine={false} width={36} />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      valueFormatter={val => (typeof val === 'number' ? minutes(val) : String(val))}
                    />
                  }
                />
                <Area
                  dataKey="avgDeltaMinutes"
                  type="monotone"
                  stroke="#E4E4E7"
                  fill="url(#silverHopFill)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ChartContainer>
            <div className="flex flex-wrap gap-2">
              {stats.map(item => (
                <Badge key={item.layer} variant="secondary" className="font-mono text-[11px]">
                  {item.layerLabel}: avg {minutes(item.avgDeltaMinutes)} ({number(item.hopCount)} hops)
                </Badge>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-400">No timed hops were recorded.</p>
        )}
      </CardContent>
    </Card>
  );
}

function Balances({ items }: { items: CaseAnalyticsResponse['taintedVsCleanStats'] }) {
  const chartData = items.map(item => ({
    name: item.holderName ? `${item.holderName.split(' ')[0]} (${item.accountId.slice(-4)})` : item.accountId,
    taintedAmount: item.taintedAmount,
    cleanBalance: item.cleanBalance,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tainted vs. Clean Balance</CardTitle>
        <CardDescription>Separation of traceable disputed funds against legitimate account balance</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {items.length ? (
          <>
            <ChartContainer config={balanceConfig} className="h-64 w-full">
              <BarChart data={chartData} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={v => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : String(v))}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      valueFormatter={val => (typeof val === 'number' ? money(val) : String(val))}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="taintedAmount" stackId="bal" fill="#F32E35" radius={[0, 0, 0, 0]} />
                <Bar dataKey="cleanBalance" stackId="bal" fill="#10B981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ChartContainer>

            <div className="grid gap-3 md:grid-cols-2">
              {items.map(item => (
                <div
                  key={item.accountId}
                  className="flex items-center justify-between gap-3 rounded-md border border-zinc-200/10 bg-[#0C0B11]/80 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-100">{item.holderName || 'Account'}</p>
                    <p className="truncate font-mono text-[11px] text-zinc-400">{item.accountId}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                    <p className="text-[#FFA0A6]">Tainted {money(item.taintedAmount)}</p>
                    <p className="text-[#77D9AF]">Clean {money(item.cleanBalance)}</p>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-400">No account balances were recorded.</p>
        )}
      </CardContent>
    </Card>
  );
}
