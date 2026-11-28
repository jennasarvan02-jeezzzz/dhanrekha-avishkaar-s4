import { Activity, Layers, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { AccountEnforcement, AccountIdentity, AccountMetrics, appliedActions, mainCulprit, riskScore } from '@/components/dashboard/AccountEnforcement';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Progress } from '@/components/ui/progress';
import { useDashboard } from '@/components/dashboard/DashboardLayout';
import { EmptyCase, FileHashes, PageHeading, Pending, RequestError } from '@/components/ui/WorkspaceUI';
import { useForensics } from '@/context/ForensicContext';
import { useCaseResource } from '@/hooks/useCaseResource';
import { api } from '@/lib/api';
import { channels, minutes, money, number } from '@/lib/format';
import type { CaseOverviewResponse } from '@/types/forensics';

const channelChartConfig = {
  amount: { label: 'Volume (INR)', color: '#D4D4D8' },
} satisfies ChartConfig;

export default function OverviewPage() {
  const { activeCaseId, loading } = useForensics();
  const { openNewCase } = useDashboard();
  const report = useCaseResource(activeCaseId, options => api.overview(activeCaseId!, options));

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Case Overview"
        description="Disputed funds, linked accounts, channel distribution, and chain-of-custody verification."
      />
      {!activeCaseId && (loading ? <Pending>Loading cases...</Pending> : <EmptyCase noCase onCreate={openNewCase} />)}
      {report.loading && !report.data && <Pending />}
      {report.error && <RequestError message={report.error} retry={report.retry} />}
      {report.data && (report.data.hasData ? <Overview data={report.data} /> : <EmptyCase />)}
    </div>
  );
}

function Overview({ data }: { data: CaseOverviewResponse }) {
  const verdict = useCaseResource(data.caseId, options => api.verdict(data.caseId, options));
  const culprit = verdict.data?.hasData ? mainCulprit(verdict.data.accounts) : undefined;
  const stats = [
    {
      label: 'Total Disputed Amount',
      value: money(data.totalDisputedAmount),
      hint: 'Traced across ingested statements',
      icon: ShieldAlert,
      accent: 'text-[#F32E35]',
    },
    {
      label: 'Accounts Linked',
      value: number(data.linkedAccountsCount),
      hint: 'Unique bank nodes in trail',
      icon: Users,
      accent: 'text-zinc-100',
    },
    {
      label: 'Layers Detected',
      value: number(data.maxLayeringDepth),
      hint: 'Maximum transfer hop depth',
      icon: Layers,
      accent: 'text-zinc-100',
    },
    {
      label: 'Trail Velocity',
      value: minutes(data.overallTrailVelocityMinutes),
      hint: 'Elapsed time across tainted hops',
      icon: Activity,
      accent: 'text-zinc-100',
    },
  ];

  const chartData = channels.map(ch => {
    const entry = data.channelDistribution.find(item => item.channel === ch);
    return {
      channel: ch,
      amount: entry?.amount ?? 0,
      count: entry?.count ?? 0,
    };
  });

  const totalVolume = chartData.reduce((sum, item) => sum + item.amount, 0) || 1;

  return (
    <div className="flex flex-col gap-6">
      {verdict.error && <RequestError message={verdict.error} retry={verdict.retry} />}
      {culprit && verdict.data && (
        <Card>
          <CardHeader><CardTitle>Main Culprit Spotlight</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid min-w-0 gap-3">
              <AccountIdentity account={culprit} />
              <AccountMetrics values={[
                ['Risk score', riskScore(culprit)], ['Tainted amount received', money(culprit.taintedAmountReceived)],
              ]} />
            </div>
            <div className="grid gap-2">
              <AccountEnforcement key={`${data.caseId}:${culprit.accountId}`} account={culprit}
                applied={appliedActions(verdict.data).get(culprit.accountId)} refreshing={verdict.loading}
                actions={['FULL_ACCOUNT_RESTRICTION']}
                freezeReason="Immediate freeze initiated from Case Overview culprit spotlight" />
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm"><Link to="/dashboard/freeze">Open Freeze &amp; Culprit</Link></Button>
                <Button asChild variant="outline" size="sm"><Link to="/dashboard/verdict">View Full Analysis</Link></Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(stat => (
          <Card key={stat.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-zinc-400">{stat.label}</CardTitle>
              <stat.icon aria-hidden className="size-4 text-zinc-400" />
            </CardHeader>
            <CardContent>
              <p className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${stat.accent}`}>
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transaction Volume by Channel</CardTitle>
          <CardDescription>Decoded monetary flow across payment rails in this case</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={channelChartConfig} className="h-60 w-full">
            <AreaChart data={chartData} margin={{ left: 8, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="silverChannelFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E4E4E7" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#E4E4E7" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="channel" tickLine={false} axisLine={false} tickMargin={8} />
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
              <Area
                dataKey="amount"
                type="monotone"
                stroke="#E4E4E7"
                fill="url(#silverChannelFill)"
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Channel Breakdown</CardTitle>
            <CardDescription>Standardised payment schema counts and total INR volume</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {chartData.map(item => {
              const share = Math.round((item.amount / totalVolume) * 100);
              return (
                <div key={item.channel} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-zinc-100">{item.channel}</span>
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        {number(item.count)} txns
                      </Badge>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-zinc-200">{money(item.amount)}</span>
                  </div>
                  <Progress
                    value={share}
                    aria-label={`${item.channel} share`}
                    indicatorClassName="bg-gradient-to-r from-zinc-400 to-zinc-100"
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle>Statement Integrity</CardTitle>
              <CardDescription className="mt-1">SHA-256 cryptographic chain of custody</CardDescription>
            </div>
            <Badge variant="emerald" className="gap-1">
              <ShieldCheck className="size-3" />
              Audit Active
            </Badge>
          </CardHeader>
          <CardContent>
            <FileHashes files={data.fileHashes} compact />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
