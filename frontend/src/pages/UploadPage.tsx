import { ArrowRight, File, FileUp, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDashboard } from '../components/dashboard/DashboardLayout';
import { Dialog } from '../components/ui/Dialog';
import { EmptyCase, FileHashes, PageHeading, Pending, RequestError } from '../components/ui/WorkspaceUI';
import { useForensics } from '../context/ForensicContext';
import { useCaseResource } from '../hooks/useCaseResource';
import { api } from '../lib/api';
import { errorMessage, money, number } from '../lib/format';

const fileKey = (file: File) => [file.name, file.size, file.lastModified].join(':');

export default function UploadPage() {
  const { activeCaseId, loading, activeCaseSummary } = useForensics();
  const { openNewCase } = useDashboard();

  return <>
    <PageHeading title="Upload Statements" description="Ingest multi-bank statements and record their chain of custody." />
    {activeCaseId
      ? <UploadCase key={activeCaseId} caseId={activeCaseId} showDelete={Boolean(activeCaseSummary)} />
      : loading ? <Pending>Loading cases…</Pending> : <EmptyCase noCase onCreate={openNewCase} />}
  </>;
}

function UploadCase({ caseId, showDelete }: { caseId: string; showDelete: boolean }) {
  const { activeCaseSummary, uploadStatements, deleteCase } = useForensics();
  const files = useCaseResource(caseId, options => api.files(caseId, options));
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [selection, setSelection] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  function addFiles(incoming: FileList | null) {
    if (!incoming || uploading) return;
    const picked = [...incoming];
    const allowed = picked.filter(file => /\.(pdf|csv|xlsx|xls)$/i.test(file.name));
    setError(allowed.length < picked.length ? 'Only PDF, CSV, XLSX, and XLS statements can be selected.' : '');
    setNotice('');
    setSelection(current => [...new Map([...current, ...allowed].map(file => [fileKey(file), file])).values()]);
  }

  async function upload() {
    if (uploading || !selection.length) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      await uploadStatements(selection);
      setSelection([]);
      setNotice('Statements uploaded. Review the chain-of-custody records below.');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setUploading(false);
    }
  }

  return <div className="page-stack">
    {activeCaseSummary && <section className="panel case-strip" aria-label="Active case details">
      <div><p className="field-label">Case ID</p><p className="mono break-all">{caseId}</p></div>
      <div><p className="field-label">Complainant</p><p className="break-words">{activeCaseSummary.complainantName}</p></div>
      <div><p className="field-label">Victim account</p><p className="mono break-all">{activeCaseSummary.victimAccountId}</p></div>
      <div><p className="field-label">Reported loss</p><p className="mono">{money(activeCaseSummary.reportedLoss)}</p></div>
    </section>}
    <section className="panel section-panel" aria-labelledby="select-files-title">
      <div className="section-title"><h2 id="select-files-title">Select bank statements</h2></div>
      <div className={dragging ? 'file-drop file-drop-active' : 'file-drop'}
        onDragEnter={event => { event.preventDefault(); dragDepth.current++; if (!uploading) setDragging(true); }}
        onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = uploading ? 'none' : 'copy'; }}
        onDragLeave={event => { event.preventDefault(); if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
        onDrop={event => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}>
        <FileUp size={32} strokeWidth={1.5} aria-hidden="true" />
        <p className="font-semibold">Drag and drop bank statements</p>
        <p className="muted text-sm">PDF, CSV, XLSX, and XLS · multiple files supported</p>
        <input ref={input} type="file" className="hidden" accept=".pdf,.csv,.xlsx,.xls" multiple disabled={uploading}
          onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
        <button type="button" className="button button-secondary" onClick={() => input.current?.click()} disabled={uploading}>Browse Files</button>
      </div>
      {selection.length > 0 && <ul className="selection-list">
        {selection.map(file => <li key={fileKey(file)}>
          <File size={16} aria-hidden="true" />
          <span className="break-all">{file.name}</span>
          <span className="mono muted text-xs">{number(Math.ceil(file.size / 1024))} KB</span>
          <button type="button" className="icon-button" aria-label={'Remove ' + file.name} disabled={uploading}
            onClick={() => setSelection(current => current.filter(item => fileKey(item) !== fileKey(file)))}><X size={16} /></button>
        </li>)}
      </ul>}
      {error && <RequestError message={error} />}
      {notice && <p className="notice" role="status">{notice}</p>}
      <div className="section-actions">
        <button type="button" className="button button-primary" disabled={!selection.length || uploading} onClick={() => void upload()}>
          <FileUp size={16} /> {uploading ? 'Processing statements…' : 'Upload Statements'}
        </button>
      </div>
    </section>
    <section className="panel section-panel" aria-labelledby="custody-title">
      <div className="section-title"><h2 id="custody-title">Chain of Custody</h2></div>
      {files.loading && !files.data && <Pending>Loading file hashes…</Pending>}
      {files.error && <RequestError message={files.error} retry={files.retry} />}
      {files.data && <FileHashes files={files.data} />}
      {!!files.data?.length && <div className="section-actions">
        <Link className="button button-primary" to="/dashboard/overview">View Case Overview <ArrowRight size={16} /></Link>
      </div>}
    </section>
    {showDelete && <div className="section-actions">
      <button type="button" className="button button-quiet" disabled={uploading} onClick={() => setDeleteOpen(true)}><Trash2 size={16} /> Delete Case</button>
    </div>}
    {deleteOpen && <DeleteCaseDialog caseId={caseId} onClose={() => setDeleteOpen(false)} onDelete={() => deleteCase(caseId)} />}
  </div>;
}

function DeleteCaseDialog({ caseId, onClose, onDelete }: { caseId: string; onClose: () => void; onDelete: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await onDelete();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <Dialog title="Delete case" onClose={() => { if (!pending) onClose(); }}>
    <div className="form-stack">
      <p className="muted">Permanently delete <span className="mono text-white break-all">{caseId}</span> and its investigation records?</p>
      {error && <RequestError message={error} />}
      <div className="dialog-actions">
        <button type="button" className="button button-secondary" disabled={pending} onClick={onClose}>Cancel</button>
        <button type="button" className="button button-danger" disabled={pending} onClick={() => void confirm()}>{pending ? 'Deleting…' : 'Delete Case'}</button>
      </div>
    </div>
  </Dialog>;
}
