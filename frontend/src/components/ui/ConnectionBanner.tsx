import { Unplug } from 'lucide-react';
import { useForensics } from '../../context/ForensicContext';
import { engineUrl } from '../../lib/api';

export function ConnectionBanner() {
  const { connection, retryConnection } = useForensics();
  if (connection !== 'offline') return null;
  return <div className="connection-banner" role="status">
    <Unplug size={18} aria-hidden="true" />
    <p>Local FastAPI engine unavailable <span className="mono">{engineUrl}</span></p>
    <button type="button" className="button button-secondary button-small" onClick={() => void retryConnection()}>
      Retry connection
    </button>
  </div>;
}
