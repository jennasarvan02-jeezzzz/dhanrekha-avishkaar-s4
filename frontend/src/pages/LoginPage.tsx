import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import CursorFlowCanvas from '../components/CursorFlowCanvas';
import { ConnectionBanner } from '../components/ui/ConnectionBanner';
import { OfficerGateLogin } from '../components/ui/smoke-login';
import { useForensics } from '../context/ForensicContext';

export default function LoginPage() {
  const { officer, loginOfficer } = useForensics();
  const navigate = useNavigate();
  if (officer) return <Navigate to="/dashboard/upload" replace />;

  return <main className="login-page">
    <CursorFlowCanvas />
    <div className="login-shell">
      <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to DHANREKHA</Link>
      <ConnectionBanner />
      <OfficerGateLogin onLogin={async credentials => {
        await loginOfficer(credentials);
        navigate('/dashboard/upload', { replace: true });
      }} />
    </div>
  </main>;
}
