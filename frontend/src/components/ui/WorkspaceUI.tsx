import { AlertCircle, FileUp, LoaderCircle, Plus, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { money, number, timestamp } from '../../lib/format';
import type { FileHashRecord, RiskLevel } from '../../types/forensics';

export function PageHeading({ title, description, actions }: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return <div className="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h2 className="bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-xl font-semibold tracking-[-0.025em] text-transparent sm:text-2xl">
        {title}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">{description}</p>
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>;
}

export function Pending({ children = 'Loading from the local engine…' }: { children?: ReactNode }) {
  return <div className="panel message" role="status">
    <LoaderCircle size={18} className="animate-spin text-[#818CF8]" aria-hidden="true" />
    <span>{children}</span>
  </div>;
}

export function RequestError({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="request-error" role="alert">
    <AlertCircle size={18} aria-hidden="true" />
    <span>{message}</span>
    {retry && <button type="button" className="button button-secondary button-small" onClick={retry}>Retry</button>}
  </div>;
}

export function EmptyCase({ noCase = false, onCreate }: { noCase?: boolean; onCreate?: () => void }) {
  return <div className="panel empty-state">
    <FileUp size={28} strokeWidth={1.5} aria-hidden="true" />
    <h2>{noCase ? 'Select or create a case' : 'No statement data available'}</h2>
    <p>{noCase ? 'Choose a case from the sidebar or create a case to start your investigation.' :
      'Upload bank statements to this case to start tracing transactions.'}</p>
    {onCreate
      ? <button className="button button-primary" onClick={onCreate} type="button"><Plus size={16} /> New Case</button>
      : <Link className="button button-primary" to="/dashboard/upload"><FileUp size={16} /> Upload Statements</Link>}
  </div>;
}

export function FileHashes({ files, compact = false }: { files: FileHashRecord[]; compact?: boolean }) {
  if (!files.length) return <p className="muted text-sm">No files recorded for this case.</p>;

  return <ul className="hash-list">
    {files.map((file, index) => <li className={compact ? 'hash-item hash-compact' : 'panel hash-item'} key={file.sha256 + '-' + index}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold break-all">{file.fileName}</p>
          <p className="muted mt-1 text-xs">
            {file.bankDetected || 'Bank undetermined'} <span aria-hidden="true">·</span> {file.fileType}
            <span aria-hidden="true"> · </span><span className="mono">{number(file.transactionCount)}</span> transactions
          </p>
        </div>
        {!compact && <span className="tag tag-green"><ShieldCheck size={14} /> Verified</span>}
      </div>
      <div className="mt-3">
        <p className="field-label">SHA-256</p>
        <code className="mono hash-code">{file.sha256}</code>
      </div>
      {!compact && <time className="muted mono mt-3 block text-xs" dateTime={file.uploadedAt}>{timestamp(file.uploadedAt)}</time>}
    </li>)}
  </ul>;
}

export function Amount({ value }: { value: number | null }) {
  return <span className="mono">{money(value)}</span>;
}

export function RiskTag({ level }: { level: RiskLevel }) {
  const tone = { HIGH: 'red', MEDIUM: 'amber', LOW: 'green' }[level];
  return <span className={'tag tag-' + tone}>{level}</span>;
}
