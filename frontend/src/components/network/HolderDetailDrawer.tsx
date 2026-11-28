import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BankLogo, detectBankCode } from '@/components/network/BankLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Amount, Pending, RequestError, RiskTag } from '@/components/ui/WorkspaceUI';
import { useCaseResource } from '@/hooks/useCaseResource';
import { api } from '@/lib/api';
import { actionLabels, number, roleLabels } from '@/lib/format';

export function HolderDetailDrawer({
  caseId,
  accountId,
  onClose,
}: {
  caseId: string;
  accountId: string;
  onClose: () => void;
}) {
  const account = useCaseResource(accountId, options => api.account(caseId, accountId, options));
  const data = account.data;
  const transactionsUrl = '/dashboard/transactions?' + new URLSearchParams({ accountId });
  const { label: bankLabel } = detectBankCode(data?.bankName, accountId);

  return (
    <Sheet open onOpenChange={open => { if (!open) onClose(); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-5 overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Account Holder Details</SheetTitle>
          <SheetDescription>Forensic profile &amp; proportionality assessment</SheetDescription>
        </SheetHeader>

        {account.loading && !data && <Pending>Loading account details...</Pending>}
        {account.error && <RequestError message={account.error} retry={account.retry} />}

        {data && (
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-3 rounded-md border border-zinc-200/12 bg-[#0B0A10] p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-md border border-zinc-200/15 bg-[#15141E]">
                  <BankLogo bankName={data.bankName} accountId={data.accountId} className="size-7" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {data.holderName || 'Account holder'}
                  </p>
                  <p className="truncate font-mono text-xs text-zinc-400">
                    {bankLabel} · {data.accountId}
                  </p>
                </div>
              </div>
              <RiskTag level={data.riskLevel} />
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Investigative Attention Score</span>
                <span className="font-mono font-semibold tabular-nums text-zinc-100">
                  {number(data.riskScore)} / 100
                </span>
              </div>
              <Progress
                value={data.riskScore}
                aria-label="Investigative attention score"
                indicatorClassName={
                  data.riskLevel === 'HIGH'
                    ? 'bg-[#F32E35]'
                    : data.riskLevel === 'MEDIUM'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#10B981]'
                }
              />
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Bank</dt>
                <dd className="mt-1 font-medium text-zinc-100">{data.bankName || bankLabel}</dd>
              </div>
              <div className="rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Role</dt>
                <dd className="mt-1 font-medium text-zinc-100">{roleLabels[data.role]}</dd>
              </div>
              <div className="col-span-2 rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Business Category</dt>
                <dd className="mt-1 font-medium text-zinc-100">{data.businessCategory || '—'}</dd>
              </div>
              <div className="rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Total Inflow</dt>
                <dd className="mt-1 text-zinc-100"><Amount value={data.totalInflow} /></dd>
              </div>
              <div className="rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Total Outflow</dt>
                <dd className="mt-1 text-zinc-100"><Amount value={data.totalOutflow} /></dd>
              </div>
              <div className="rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Current Balance</dt>
                <dd className="mt-1 text-zinc-100"><Amount value={data.currentBalance} /></dd>
              </div>
              <div className="rounded-md border border-zinc-200/10 bg-[#0B0A10] p-3">
                <dt className="text-zinc-400">Tainted Received</dt>
                <dd className="mt-1 text-[#F32E35]"><Amount value={data.taintedAmountReceived} /></dd>
              </div>
            </dl>

            <Separator />

            <section className="grid gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Explainable Risk Indicators
              </h4>
              {data.explainableReasons.length ? (
                <ul className="grid gap-1.5 pl-4 text-xs leading-relaxed text-zinc-300 list-disc">
                  {data.explainableReasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-500">No risk indicators recorded.</p>
              )}
            </section>

            <section className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/12 bg-[#0B0A10] px-3.5 py-3">
              <span className="text-xs text-zinc-400">Recommended Action</span>
              <Badge
                variant={
                  data.recommendedAction === 'FULL_ACCOUNT_RESTRICTION'
                    ? 'destructive'
                    : data.recommendedAction === 'MICRO_LIEN_ONLY'
                      ? 'emerald'
                      : 'secondary'
                }
              >
                {actionLabels[data.recommendedAction]}
              </Badge>
            </section>

            <Button asChild variant="outline" className="self-start">
              <Link to={transactionsUrl}>
                View Account Transactions
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
