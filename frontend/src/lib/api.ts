import type {
  AccountNodeData, ActionOverride, CaseAnalyticsResponse, CaseOverviewResponse, CaseRecord, CaseSummary,
  EvidenceBasisResponse, FileHashRecord, NetworkGraphResponse, NewCase, OfficerCredentials, OfficerLoginResponse,
  OfficerProfile, Transaction, TransactionAnatomyResponse, TransactionFilters, VerdictResponse,
} from '../types/forensics';

export const engineUrl = 'http://127.0.0.1:8000';

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = RequestInit & { token?: string | null; timeout?: number };
type ReadOptions = Pick<RequestOptions, 'signal' | 'token'>;

function serverMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object' || !('detail' in payload)) return undefined;
  if (typeof payload.detail === 'string') return payload.detail;
  if (Array.isArray(payload.detail)) {
    const errors = payload.detail.map((item: { loc?: unknown[]; msg?: string }) => {
      if (!item?.msg) return '';
      const field = item.loc?.at(-1);
      return field ? field + ' — ' + item.msg : item.msg;
    }).filter(Boolean);
    return errors.join(' · ') || undefined;
  }
  return undefined;
}

async function request(path: string, options: RequestOptions = {}) {
  const { token, timeout = 15000, signal, ...init } = options;
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const deadline = AbortSignal.timeout(timeout);

  try {
    const response = await fetch('/api' + path, {
      ...init,
      headers,
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    if (response.ok) return response;

    const payload: unknown = await response.json().catch(() => undefined);
    const unavailable = [502, 503, 504].includes(response.status);
    throw new ApiError(
      serverMessage(payload) ?? (unavailable
        ? 'The local FastAPI engine is unavailable.'
        : 'The local engine returned HTTP ' + response.status + '.'),
      response.status,
    );
  } catch (error) {
    if (signal?.aborted || error instanceof ApiError) throw error;
    const message = deadline.aborted
      ? 'The local engine took too long to respond.'
      : 'Could not reach the local FastAPI engine at ' + engineUrl + '.';
    throw new ApiError(message);
  }
}

async function json<T>(path: string, options?: RequestOptions): Promise<T> {
  const response = await request(path, options);
  try {
    return await response.json() as T;
  } catch {
    if (options?.signal?.aborted) throw options.signal.reason;
    throw new ApiError('The local engine returned unreadable data.');
  }
}

function body(value: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  };
}

function query(values: Record<string, string | boolean | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const result = params.toString();
  return result ? '?' + result : '';
}

const casePath = (caseId: string) => '/cases/' + encodeURIComponent(caseId);
const accountPath = (caseId: string, accountId: string) =>
  casePath(caseId) + '/accounts/' + encodeURIComponent(accountId);

export const api = {
  health: (options?: ReadOptions) => json<unknown>('/health', { ...options, timeout: 4500 }),
  researchMetadata: (options?: ReadOptions) => json<unknown>('/research/metadata', options),
  login: (credentials: OfficerCredentials) => json<OfficerLoginResponse>('/auth/login', body(credentials)),
  me: (options: ReadOptions) => json<OfficerProfile>('/auth/me', options),
  logout: (token: string) => request('/auth/logout', { method: 'POST', token, timeout: 4500 }),
  cases: (options?: ReadOptions) => json<CaseSummary[]>('/cases', options),
  createCase: (record: NewCase, token: string | null) =>
    request('/cases', { ...body(record), token }),
  case: (caseId: string, options?: ReadOptions) => json<CaseRecord>(casePath(caseId), options),
  deleteCase: (caseId: string, token: string | null) =>
    request(casePath(caseId), { method: 'DELETE', token }),
  upload: (caseId: string, files: File[], token: string | null) => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return request(casePath(caseId) + '/upload', { method: 'POST', body: form, token, timeout: 180000 });
  },
  files: async (caseId: string, options?: ReadOptions): Promise<FileHashRecord[]> => {
    const res = await json<FileHashRecord[] | { fileHashes?: FileHashRecord[] }>(casePath(caseId) + '/files', options);
    return Array.isArray(res) ? res : res.fileHashes ?? [];
  },
  overview: (caseId: string, options?: ReadOptions) =>
    json<CaseOverviewResponse>(casePath(caseId) + '/overview', options),
  transactions: (caseId: string, filters: TransactionFilters, options?: ReadOptions) =>
    json<Transaction[]>(casePath(caseId) + '/transactions' + query({ ...filters }), options),
  transaction: (caseId: string, txId: string, options?: ReadOptions) =>
    json<TransactionAnatomyResponse>(casePath(caseId) + '/transactions/' + encodeURIComponent(txId), options),
  analytics: (caseId: string, options?: ReadOptions) =>
    json<CaseAnalyticsResponse>(casePath(caseId) + '/analytics', options),
  network: (caseId: string, taintedOnly: boolean, options?: ReadOptions) =>
    json<NetworkGraphResponse>(casePath(caseId) + '/network' + query({ taintedOnly }), options),
  account: (caseId: string, accountId: string, options?: ReadOptions) =>
    json<AccountNodeData>(accountPath(caseId, accountId), options),
  evidence: (caseId: string, accountId: string, options?: ReadOptions) =>
    json<EvidenceBasisResponse>(accountPath(caseId, accountId) + '/evidence', options),
  verdict: (caseId: string, options?: ReadOptions) =>
    json<VerdictResponse>(casePath(caseId) + '/verdict', options),
  override: (caseId: string, accountId: string, override: ActionOverride, token: string) =>
    request(accountPath(caseId, accountId) + '/override', { ...body(override), token }),
  async report(caseId: string, officer: OfficerProfile, token?: string | null) {
    const params = query({ officerName: officer.name, officerBadge: officer.badgeId, station: officer.station });
    const response = await request(casePath(caseId) + '/report' + params, { token, timeout: 90000 });
    const report = await response.blob();
    if (await report.slice(0, 5).text() !== '%PDF-') {
      throw new ApiError('The local engine did not return a PDF report.');
    }
    const url = URL.createObjectURL(report);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'DHANREKHA_Case_Report_' + caseId + '.pdf';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  },
};
