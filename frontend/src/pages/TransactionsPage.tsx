import { ArrowRight, Check, Copy, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDashboard } from '../components/dashboard/DashboardLayout';
import { EmptyCase, PageHeading, Pending, RequestError } from '../components/ui/WorkspaceUI';
import { useForensics } from '../context/ForensicContext';
import { useCaseResource } from '../hooks/useCaseResource';
import { api } from '../lib/api';
import { channels, ledgerTime, minutes, money } from '../lib/format';
import type { PaymentChannel } from '../types/forensics';

export default function TransactionsPage() {
  const { activeCaseId, loading } = useForensics();
  const { openNewCase } = useDashboard();
  return <>
    <PageHeading title="Transactions" description="Search the standardised multi-bank ledger and inspect individual transfers." />
    {activeCaseId ? <CaseLedger key={activeCaseId} caseId={activeCaseId} /> :
      loading ? <Pending>Loading cases…</Pending> : <EmptyCase noCase onCreate={openNewCase} />}
  </>;
}

function CaseLedger({ caseId }: { caseId: string }) {
  const overview = useCaseResource(caseId, options => api.overview(caseId, options));
  if (overview.error) return <RequestError message={overview.error} retry={overview.retry} />;
  if (!overview.data) return <Pending />;
  return overview.data.hasData ? <Ledger caseId={caseId} /> : <EmptyCase />;
}

function Ledger({ caseId }: { caseId: string }) {
  const [params, setParams] = useSearchParams();
  const accountId = params.get('accountId') || undefined;
  const [search, setSearch] = useState('');
  const [settledSearch, setSettledSearch] = useState('');
  const [channel, setChannel] = useState<PaymentChannel | ''>('');
  const [taintedOnly, setTaintedOnly] = useState(false);
  const [selection, setSelection] = useState<{ id: string; scope: string } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledSearch(search.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [search]);

  const scope = JSON.stringify([caseId, accountId, channel, taintedOnly, settledSearch]);
  const ledger = useCaseResource(scope, options => api.transactions(caseId, {
    channel: channel || undefined, taintedOnly, accountId, search: settledSearch,
  }, options));
  const txId = selection?.scope === scope ? selection.id : null;
  if (ledger.data?.length === 0 && !accountId && !channel && !taintedOnly && !settledSearch) return <EmptyCase />;

  return <div className="ledger-grid">
    <section className="panel section-panel ledger-panel" aria-label="Standardised multi-bank ledger">
      <div className="section-title"><h2>Standardised Multi-Bank Ledger</h2></div>
      <div className="ledger-filters">
        <label className="search-input">
          <Search size={16} aria-hidden="true" />
          <input className="input" aria-label="Search transactions" type="search" placeholder="Search UTR, narration, or account"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <select className="input" aria-label="Payment channel" value={channel}
          onChange={event => setChannel(event.target.value as PaymentChannel | '')}>
          <option value="">All channels</option>
          {channels.map(item => <option key={item}>{item}</option>)}
        </select>
        <label className="check-label"><input type="checkbox" checked={taintedOnly} onChange={event => setTaintedOnly(event.target.checked)} /> Tainted Only</label>
      </div>
      {accountId && <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>Account <span className="mono break-all">{accountId}</span></span>
        <button type="button" className="button button-secondary button-small" onClick={() => {
          const next = new URLSearchParams(params);
          next.delete('accountId');
          setParams(next);
        }}>Clear account filter</button>
      </div>}
      {ledger.loading && !ledger.data && <Pending>Loading transactions…</Pending>}
      {ledger.error && <RequestError message={ledger.error} retry={ledger.retry} />}
      {ledger.data && (ledger.data.length ? <div className="table-scroll ledger-scroll">
        <table className="data-table ledger-table">
          <thead><tr>
            <th scope="col">Timestamp</th><th scope="col">UTR / Ref ID</th><th scope="col">Channel</th>
            <th scope="col">Sender → Receiver</th><th scope="col" className="numeric">Amount (INR)</th><th scope="col">Status</th>
          </tr></thead>
          <tbody>{ledger.data.map(transaction => <tr key={transaction.id} className={txId === transaction.id ? 'row-selected' : ''}
            onClick={() => setSelection({ id: transaction.id, scope })}>
            <td className="mono">{ledgerTime(transaction)}</td>
            <td><button className="ref-button mono" type="button" aria-pressed={txId === transaction.id}
              onClick={event => { event.stopPropagation(); setSelection({ id: transaction.id, scope }); }}>
              {transaction.refId || 'Inspect'}
            </button></td>
            <td>{transaction.channel}</td>
            <td><div className="ledger-parties mono"><span>{transaction.senderAccount || '—'}</span><ArrowRight size={12} /><span>{transaction.receiverAccount || '—'}</span></div></td>
            <td className="mono numeric">{money(Math.abs(transaction.debit || transaction.credit))}</td>
            <td><span className={'tag ' + (transaction.isTainted ? 'tag-red' : 'tag-neutral')}>{transaction.isTainted ? 'Tainted' : 'Clean'}</span></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="muted text-sm">No transactions match the current filters.</p>)}
    </section>
    <section className="panel section-panel inspector" aria-labelledby="anatomy-title">
      <div className="section-title"><h2 id="anatomy-title">Transaction Anatomy</h2></div>
      {txId ? <Anatomy key={txId} caseId={caseId} txId={txId} /> :
        <p className="muted text-sm">Select a transaction to review its narration, counterparties, and disputed amount.</p>}
    </section>
  </div>;
}

function Anatomy({ caseId, txId }: { caseId: string; txId: string }) {
  const transaction = useCaseResource(txId, options => api.transaction(caseId, txId, options));
  const [copyStatus, setCopyStatus] = useState('');
  const data = transaction.data;
  if (transaction.error) return <RequestError message={transaction.error} retry={transaction.retry} />;
  if (!data) return <Pending>Loading transaction…</Pending>;

  async function copyRef(refId: string) {
    try {
      await navigator.clipboard.writeText(refId);
      setCopyStatus('Reference copied.');
    } catch {
      setCopyStatus('Clipboard unavailable. Select the reference to copy it.');
    }
  }

  return <>
    <div>
      <p className="field-label">Raw narration</p>
      <p className="raw-narration mono">{data.rawNarration || '—'}</p>
    </div>
    <dl className="detail-grid">
      <div><dt>Sender</dt><dd>{data.senderName || '—'}</dd><dd className="mono muted">{data.senderAccount || '—'}</dd></div>
      <div><dt>Receiver</dt><dd>{data.receiverName || '—'}</dd><dd className="mono muted">{data.receiverAccount || '—'}</dd></div>
      <div className="detail-wide"><dt>UTR / Reference ID</dt><dd className="flex items-start justify-between gap-2">
        <span className="mono break-all">{data.refId || '—'}</span>
        {data.refId && <button type="button" className="icon-button copy-button" aria-label="Copy reference ID"
          onClick={() => void copyRef(data.refId)}>{copyStatus === 'Reference copied.' ? <Check size={16} /> : <Copy size={16} />}</button>}
      </dd><dd aria-live="polite" className="muted text-xs">{copyStatus}</dd></div>
      <div><dt>Payment channel</dt><dd>{data.channel}</dd></div>
      <div><dt>Hop delta</dt><dd className="mono">{minutes(data.hopDeltaMinutes)}</dd></div>
      <div><dt>Tainted amount</dt><dd className="mono text-[#F32E35]">{money(data.taintedAmount)}</dd></div>
      <div><dt>Source file</dt><dd>{data.transaction.sourceFile || '—'}</dd></div>
    </dl>
  </>;
}
