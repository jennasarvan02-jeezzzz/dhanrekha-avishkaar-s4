import { Download, FileSearch, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useDashboard } from '../components/dashboard/DashboardLayout';
import { EvidenceBasisDrawer } from '../components/dashboard/EvidenceBasisDrawer';
import { EmptyCase, PageHeading, Pending, RequestError, RiskTag } from '../components/ui/WorkspaceUI';
import { useForensics } from '../context/ForensicContext';
import { useCaseResource } from '../hooks/useCaseResource';
import { api } from '../lib/api';
import { actionLabels, actionOptions, errorMessage, number, roleLabels, timestamp } from '../lib/format';
import type { AccountNodeData, AuditLogEntry, RecommendedAction } from '../types/forensics';

const actionTone: Record<RecommendedAction, string> = {
  FULL_ACCOUNT_RESTRICTION: 'red', MICRO_LIEN_ONLY: 'green', NO_ACTION: 'neutral',
};
const riskColors = { HIGH: '#F32E35', MEDIUM: '#F59E0B', LOW: '#10B981' };

export default function VerdictPage() {
  const { activeCaseId, loading } = useForensics();
  const { openNewCase } = useDashboard();
  return <>
    <PageHeading title="Risk & Verdict" description="Evaluate account risk, review linked evidence, and file the official case report." />
    {activeCaseId ? <CaseVerdict key={activeCaseId} caseId={activeCaseId} /> :
      loading ? <Pending>Loading cases…</Pending> : <EmptyCase noCase onCreate={openNewCase} />}
  </>;
}

function CaseVerdict({ caseId }: { caseId: string }) {
  const verdict = useCaseResource(caseId, options => api.verdict(caseId, options));
  const { downloadOfficialCaseReport } = useForensics();
  const [evidenceAccount, setEvidenceAccount] = useState<string | null>(null);
  const [reportPending, setReportPending] = useState(false);
  const [reportError, setReportError] = useState('');
  const data = verdict.data;

  async function download() {
    if (reportPending) return;
    setReportPending(true);
    setReportError('');
    try { await downloadOfficialCaseReport(); }
    catch (failure) { setReportError(errorMessage(failure)); }
    finally { setReportPending(false); }
  }

  if (verdict.error) return <RequestError message={verdict.error} retry={verdict.retry} />;
  if (!data) return <Pending />;
  if (!data.hasData) return <EmptyCase />;

  const accounts = [...data.accounts].sort((a, b) => b.riskScore - a.riskScore);
  return <div className="page-stack">
    <section className="verdict-summary" aria-labelledby="recommendations-title">
      <h2 id="recommendations-title">Sure-Shot Recommended Action</h2>
      <div className="action-grid">
        {actionOptions.map(action => {
          const count = accounts.filter(account => account.recommendedAction === action).length;
          return <div key={action} className={'panel action-summary action-' + actionTone[action]}>
            <p>{actionLabels[action]}</p><p><strong className="mono">{number(count)}</strong> {count === 1 ? 'account' : 'accounts'}</p>
          </div>;
        })}
      </div>
    </section>
    <section className="verdict-summary" aria-labelledby="risk-title">
      <h2 id="risk-title">Account Risk Evaluation</h2>
      {accounts.length ? <div className="risk-list">{accounts.map(account => <RiskAccount key={account.accountId} account={account}
        onEvidence={() => setEvidenceAccount(account.accountId)} />)}</div> : <p className="muted text-sm">No accounts were evaluated.</p>}
    </section>
    <AuditTrail entries={data.auditLogs} />
    <div className="panel report-bar">
      {reportError && <RequestError message={reportError} />}
      <div className="report-action">
        <p className="font-semibold">Official Case Report</p>
        <button type="button" className="button button-primary" onClick={() => void download()} disabled={reportPending}>
          {reportPending ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
          {reportPending ? 'Generating report…' : 'Download Official Case Report'}
        </button>
      </div>
    </div>
    {evidenceAccount && <EvidenceBasisDrawer key={evidenceAccount} caseId={caseId} accountId={evidenceAccount}
      onClose={() => setEvidenceAccount(null)} />}
  </div>;
}

function RiskAccount({ account, onEvidence }: { account: AccountNodeData; onEvidence: () => void }) {
  const score = Math.max(0, Math.min(100, account.riskScore));
  return <article className="panel risk-card">
    <div className="risk-card-main">
      <div className="risk-identity">
        <div>
          <h3>{account.holderName || 'Account holder'}</h3>
          <p className="muted text-sm break-words">{account.bankName || 'Bank undetermined'} · {roleLabels[account.role]} · <span className="mono break-all">{account.accountId}</span></p>
        </div>
        <RiskTag level={account.riskLevel} />
      </div>
      <div className="risk-score">
        <div><span>Investigative Attention Score</span><strong className="mono">{number(account.riskScore)} / 100</strong></div>
        <div className="risk-meter" role="progressbar" aria-label="Investigative Attention Score"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
          <span style={{ width: score + '%', background: riskColors[account.riskLevel] }} />
        </div>
      </div>
      {account.explainableReasons.length ? <ul className="reason-list">{account.explainableReasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>
        : <p className="muted text-sm">No risk indicators recorded.</p>}
      <button type="button" className="button button-secondary self-start" onClick={onEvidence}><FileSearch size={16} /> View Evidence Basis</button>
    </div>
    <div className="risk-card-action">
      <div><p className="field-label">Current recommended action</p>
        <p className={'action-text action-' + actionTone[account.recommendedAction]}>{actionLabels[account.recommendedAction]}</p>
      </div>
      <OverrideForm key={account.recommendedAction} account={account} />
    </div>
  </article>;
}

function OverrideForm({ account }: { account: AccountNodeData }) {
  const { overrideAccountAction } = useForensics();
  const [action, setAction] = useState<RecommendedAction>(account.recommendedAction);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !reason.trim() || action === account.recommendedAction) return;
    setPending(true);
    setError('');
    try {
      await overrideAccountAction(account.accountId, action, reason.trim());
      setReason('');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <form className="override-form" onSubmit={event => void submit(event)} aria-label={'Officer override for ' + account.accountId}>
    <label className="form-field">New action
      <select className="input" value={action} onChange={event => setAction(event.target.value as RecommendedAction)} disabled={pending} required>
        {actionOptions.map(option => <option key={option} value={option}>{actionLabels[option]}</option>)}
      </select>
    </label>
    <label className="form-field">Override reason
      <textarea className="input" rows={2} value={reason} onChange={event => setReason(event.target.value)}
        placeholder="Record the basis for this decision" disabled={pending} required />
    </label>
    {error && <RequestError message={error} />}
    <button type="submit" className="button button-secondary self-start"
      disabled={pending || !reason.trim() || action === account.recommendedAction}>{pending ? 'Saving…' : 'Apply Override'}</button>
  </form>;
}

function AuditTrail({ entries }: { entries: AuditLogEntry[] }) {
  const logs = [...entries].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  return <section className="panel section-panel">
    <div className="section-title"><h2>Officer Override Audit Log</h2></div>
    {logs.length ? <div className="table-scroll"><table className="data-table">
      <thead><tr>
        <th scope="col">Timestamp</th><th scope="col">Officer Badge</th><th scope="col">Account</th>
        <th scope="col">Previous Action</th><th scope="col">New Action</th><th scope="col">Reason</th>
      </tr></thead>
      <tbody>{logs.map(entry => <tr key={entry.id}>
        <td className="mono"><time dateTime={entry.timestamp}>{timestamp(entry.timestamp)}</time></td>
        <td className="mono">{entry.officerBadge}</td><td className="mono">{entry.accountId}</td>
        <td>{actionLabels[entry.previousAction]}</td><td>{actionLabels[entry.newAction]}</td><td>{entry.reason}</td>
      </tr>)}</tbody>
    </table></div> : <p className="muted text-sm">No officer overrides recorded.</p>}
  </section>;
}
