import { useCaseResource } from '../../hooks/useCaseResource';
import { api } from '../../lib/api';
import { actionLabels, ledgerTime, money, number, roleLabels } from '../../lib/format';
import { Dialog } from '../ui/Dialog';
import { FileHashes, Pending, RequestError, RiskTag } from '../ui/WorkspaceUI';

export function EvidenceBasisDrawer({ caseId, accountId, onClose }: { caseId: string; accountId: string; onClose: () => void }) {
  const evidence = useCaseResource(accountId, options => api.evidence(caseId, accountId, options));
  const data = evidence.data;

  return <Dialog title="Evidence Basis" drawer onClose={onClose}>
    <div className="page-stack">
      {evidence.loading && !data && <Pending>Loading evidence…</Pending>}
      {evidence.error && <RequestError message={evidence.error} retry={evidence.retry} />}
      {data && <>
        <div className="drawer-identity">
          <div><h3>{data.holderName || 'Account holder'}</h3><p className="mono muted break-all">{data.accountId}</p></div>
          <RiskTag level={data.riskLevel} />
        </div>
        <dl className="detail-grid">
          <div><dt>Role</dt><dd>{roleLabels[data.role]}</dd></div>
          <div><dt>Risk score</dt><dd className="mono">{number(data.riskScore)} / 100</dd></div>
          <div className="detail-wide"><dt>Recommended action</dt><dd>{actionLabels[data.recommendedAction]}</dd></div>
        </dl>
        <section className="detail-section">
          <h3>Explainable Risk Indicators</h3>
          {data.explainableReasons.length ? <ul className="reason-list">{data.explainableReasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>
            : <p className="muted text-sm">No risk indicators recorded.</p>}
        </section>
        <section className="detail-section">
          <h3>Linked UTRs</h3>
          {data.linkedUtrs.length ? <ul className="mono reference-list">{data.linkedUtrs.map((ref, index) => <li key={index}>{ref}</li>)}</ul>
            : <p className="muted text-sm">No linked references recorded.</p>}
        </section>
        <section className="detail-section">
          <h3>Matching Transactions</h3>
          {data.matchingTransactions.length ? <div className="table-scroll"><table className="data-table">
            <thead><tr><th scope="col">Reference</th><th scope="col">Timestamp</th><th scope="col" className="numeric">Tainted Amount</th></tr></thead>
            <tbody>{data.matchingTransactions.map(transaction => <tr key={transaction.id}>
              <th className="mono" scope="row">{transaction.refId || '—'}</th>
              <td className="mono">{ledgerTime(transaction)}</td><td className="mono numeric">{money(transaction.taintedAmount)}</td>
            </tr>)}</tbody>
          </table></div> : <p className="muted text-sm">No matching transactions recorded.</p>}
        </section>
        <section className="detail-section">
          <h3>Source File Hashes</h3><FileHashes files={data.sourceFileHashes} compact />
        </section>
      </>}
    </div>
  </Dialog>;
}
