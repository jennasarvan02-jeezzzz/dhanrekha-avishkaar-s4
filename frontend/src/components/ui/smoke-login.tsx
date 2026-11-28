import { ArrowRight, LoaderCircle } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage } from '../../lib/format';
import type { OfficerCredentials } from '../../types/forensics';
import { RequestError } from './WorkspaceUI';

export function OfficerGateLogin({ onLogin }: { onLogin: (credentials: OfficerCredentials) => Promise<void> }) {
  const reduceMotion = useReducedMotion();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const credentials = {
      name: String(data.get('name') ?? '').trim(),
      badgeId: String(data.get('badgeId') ?? '').trim(),
      station: String(data.get('station') ?? '').trim(),
    };
    if (Object.values(credentials).some(value => !value)) {
      setError('Enter your officer name, badge ID, and station.');
      return;
    }
    const pin = form.elements.namedItem('stationPin');
    if (!(pin instanceof HTMLInputElement) || !/^[0-9]{4,8}$/.test(pin.value)) {
      setError('Enter a station PIN using 4 to 8 digits.');
      return;
    }

    setPending(true);
    setError('');
    try {
      await onLogin(credentials);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <motion.div className="gate-stack"
    initial={reduceMotion ? false : { opacity: 0, y: 24 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: reduceMotion ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}>
    <div className="gate-card">
      <div className="gate-visual">
        <div className="gate-visual-copy">
          <p className="gate-wordmark">DHANREKHA</p>
          <p>Every Rupee Traced.<br />Every Freeze Justified.</p>
          <p className="gate-caption">Offline-first financial forensics</p>
        </div>
      </div>
      <div className="gate-form-area">
        <h1>Offline Officer Access Gate</h1>
        <p className="muted">Enter your officer details to open the local investigation workspace.</p>
        <form onSubmit={event => void submit(event)} className="gate-form">
          <label className="form-field">Officer Name
            <input className="input" name="name" autoComplete="name" placeholder="Insp. Sarvan Jenna" required disabled={pending} />
          </label>
          <label className="form-field">Badge ID
            <input className="input mono" name="badgeId" autoComplete="username" spellCheck={false} placeholder="IO-CYBER-104" required disabled={pending} />
          </label>
          <label className="form-field">Station
            <input className="input" name="station" autoComplete="organization" placeholder="Cyber Crime PS" required disabled={pending} />
          </label>
          <label className="form-field">Station PIN
            <input className="input mono" name="stationPin" type="password" inputMode="numeric" autoComplete="off"
              pattern="[0-9]{4,8}" minLength={4} maxLength={8} aria-describedby="station-pin-help" required disabled={pending} />
            <span className="muted text-xs" id="station-pin-help">4 to 8 digits for this local session.</span>
          </label>
          {error && <RequestError message={error} />}
          <button type="submit" className="button button-primary gate-submit" disabled={pending}>
            {pending ? 'Opening workspace…' : 'Open Officer Workspace'}
            {pending ? <LoaderCircle className="animate-spin" size={18} /> : <ArrowRight size={18} />}
          </button>
        </form>
      </div>
    </div>
  </motion.div>;
}
