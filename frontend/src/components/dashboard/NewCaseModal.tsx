import { useState } from 'react';
import type { FormEvent } from 'react';
import { useForensics } from '../../context/ForensicContext';
import { errorMessage } from '../../lib/format';
import { Dialog } from '../ui/Dialog';
import { RequestError } from '../ui/WorkspaceUI';

export function NewCaseModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { createNewCase } = useForensics();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const caseId = String(form.get('caseId') ?? '').trim();
    const complainantName = String(form.get('complainantName') ?? '').trim();
    const victimAccountId = String(form.get('victimAccountId') ?? '').trim();
    const reportedLoss = String(form.get('reportedLoss') ?? '').trim();
    const amount = Number(reportedLoss);

    if (!caseId || !complainantName || !victimAccountId || !reportedLoss || !Number.isFinite(amount) || amount < 0) {
      setError('Enter all case details and a valid reported loss.');
      return;
    }
    setPending(true);
    setError('');
    try {
      await createNewCase({ caseId, complainantName, victimAccountId, reportedLoss: amount });
      onCreated();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <Dialog title="New case" onClose={() => { if (!pending) onClose(); }}>
    <form className="form-stack" onSubmit={event => void submit(event)}>
      <label className="form-field">Case ID
        <input className="input mono" name="caseId" required disabled={pending} autoComplete="off" spellCheck={false} />
      </label>
      <label className="form-field">Complainant name
        <input className="input" name="complainantName" required disabled={pending} />
      </label>
      <label className="form-field">Victim account number
        <input className="input mono" name="victimAccountId" required disabled={pending} autoComplete="off" spellCheck={false} />
      </label>
      <label className="form-field">Reported loss (INR)
        <input className="input mono" name="reportedLoss" type="number" inputMode="decimal" min="0" step="0.01" required disabled={pending} />
      </label>
      {error && <RequestError message={error} />}
      <div className="dialog-actions">
        <button type="button" className="button button-secondary" onClick={onClose} disabled={pending}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={pending}>{pending ? 'Creating…' : 'Create Case'}</button>
      </div>
    </form>
  </Dialog>;
}
