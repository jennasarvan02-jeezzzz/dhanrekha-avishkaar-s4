import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import { errorMessage } from '../lib/format';
import type { CaseSummary, NewCase, OfficerCredentials, OfficerProfile, RecommendedAction } from '../types/forensics';

type Connection = 'checking' | 'online' | 'offline';

interface Session {
  token: string | null;
  officer: OfficerProfile | null;
}

interface ForensicState extends Session {
  cases: CaseSummary[];
  activeCaseId: string | null;
  activeCaseSummary: CaseSummary | null;
  loading: boolean;
  error: string | null;
  connection: Connection;
  revision: number;
  loginOfficer: (credentials: OfficerCredentials) => Promise<void>;
  logoutOfficer: () => Promise<void>;
  refreshCases: () => Promise<void>;
  retryConnection: () => Promise<void>;
  createNewCase: (record: NewCase) => Promise<void>;
  switchCase: (caseId: string) => void;
  deleteCase: (caseId: string) => Promise<void>;
  uploadStatements: (files: File[]) => Promise<void>;
  overrideAccountAction: (accountId: string, newAction: RecommendedAction, reason: string) => Promise<void>;
  downloadOfficialCaseReport: () => Promise<void>;
}

const Context = createContext<ForensicState | null>(null);
const emptySession: Session = { token: null, officer: null };

function readStorage(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // The workspace remains usable if browser storage is disabled.
  }
}

function readSession(): Session {
  try {
    const token = readStorage('accessToken');
    const profile = readStorage('officer');
    if (!token || !profile) return emptySession;
    const officer: OfficerProfile = JSON.parse(profile);
    if (![officer.name, officer.badgeId, officer.station, officer.loggedInAt].every(value => typeof value === 'string')) {
      return emptySession;
    }
    return { token, officer };
  } catch {
    return emptySession;
  }
}

export function ForensicProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(() => readStorage('activeCaseId'));
  const [loading, setLoading] = useState(Boolean(session.token));
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>('checking');
  const [revision, setRevision] = useState(0);
  const sessionVersion = useRef(0);
  const caseRequest = useRef<AbortController | null>(null);
  const healthRequest = useRef<AbortController | null>(null);
  const { officer, token } = session;

  useEffect(() => {
    writeStorage('accessToken', token);
    writeStorage('officer', officer ? JSON.stringify(officer) : null);
  }, [officer, token]);

  useEffect(() => {
    writeStorage('activeCaseId', token ? activeCaseId : null);
  }, [activeCaseId, token]);

  const clearSession = useCallback(() => {
    sessionVersion.current++;
    caseRequest.current?.abort();
    setSession(emptySession);
    setCases([]);
    setActiveCaseId(null);
    setLoading(false);
    setError(null);
  }, []);

  const retryConnection = useCallback(async () => {
    healthRequest.current?.abort();
    const request = new AbortController();
    healthRequest.current = request;
    try {
      await api.health({ signal: request.signal });
      if (!request.signal.aborted) setConnection('online');
    } catch {
      if (!request.signal.aborted) setConnection('offline');
    }
  }, []);

  useEffect(() => {
    void retryConnection();
    const poll = window.setInterval(() => void retryConnection(), 15000);
    window.addEventListener('online', retryConnection);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('online', retryConnection);
      healthRequest.current?.abort();
    };
  }, [retryConnection]);

  useEffect(() => {
    if (!token || connection !== 'online') return;
    const request = new AbortController();
    const version = sessionVersion.current;
    void api.me({ token, signal: request.signal }).then(profile => {
      if (!request.signal.aborted && version === sessionVersion.current) {
        setSession({ token, officer: profile });
      }
    }).catch((failure: unknown) => {
      if (!request.signal.aborted && version === sessionVersion.current &&
        failure instanceof ApiError && (failure.status === 401 || failure.status === 403)) clearSession();
    });
    return () => request.abort();
  }, [clearSession, connection, token]);

  const refreshCases = useCallback(async () => {
    if (!token) return;
    caseRequest.current?.abort();
    const request = new AbortController();
    caseRequest.current = request;
    const version = sessionVersion.current;
    setLoading(true);
    setError(null);
    try {
      const next = await api.cases({ token, signal: request.signal });
      if (request.signal.aborted || version !== sessionVersion.current) return;
      setCases(next);
      setActiveCaseId(current => next.some(item => item.caseId === current) ? current : next[0]?.caseId ?? null);
    } catch (failure) {
      if (request.signal.aborted || version !== sessionVersion.current) return;
      if (failure instanceof ApiError && failure.status === 401) clearSession();
      else setError(errorMessage(failure));
    } finally {
      if (!request.signal.aborted && version === sessionVersion.current) setLoading(false);
    }
  }, [clearSession, token]);

  useEffect(() => {
    if (!token || connection === 'checking') return;
    void refreshCases();
    return () => caseRequest.current?.abort();
  }, [connection, refreshCases, token]);

  const loginOfficer = useCallback(async (credentials: OfficerCredentials) => {
    const response = await api.login(credentials);
    sessionVersion.current++;
    setLoading(true);
    setSession({ token: response.accessToken, officer: response.officer });
    setConnection('online');
  }, []);

  const logoutOfficer = useCallback(async () => {
    clearSession();
    if (token) await api.logout(token).catch(() => undefined);
  }, [clearSession, token]);

  const switchCase = useCallback((caseId: string) => {
    if (cases.some(item => item.caseId === caseId)) setActiveCaseId(caseId);
  }, [cases]);

  const createNewCase = useCallback(async (record: NewCase) => {
    const version = sessionVersion.current;
    await api.createCase(record, token);
    if (version !== sessionVersion.current) return;
    setActiveCaseId(record.caseId);
    setRevision(current => current + 1);
    await refreshCases();
  }, [refreshCases, token]);

  const deleteCase = useCallback(async (caseId: string) => {
    const version = sessionVersion.current;
    await api.deleteCase(caseId, token);
    if (version !== sessionVersion.current) return;
    caseRequest.current?.abort();
    setCases(current => current.filter(item => item.caseId !== caseId));
    setActiveCaseId(current => current === caseId ? null : current);
    setRevision(current => current + 1);
    await refreshCases();
  }, [refreshCases, token]);

  const uploadStatements = useCallback(async (files: File[]) => {
    if (!activeCaseId || files.length === 0) throw new Error('Select a case and at least one statement.');
    const version = sessionVersion.current;
    await api.upload(activeCaseId, files, token);
    if (version !== sessionVersion.current) return;
    setRevision(current => current + 1);
    await refreshCases();
  }, [activeCaseId, refreshCases, token]);

  const overrideAccountAction = useCallback(async (accountId: string, newAction: RecommendedAction, reason: string) => {
    if (!activeCaseId || !officer || !token) throw new Error('An active case and officer session are required.');
    const version = sessionVersion.current;
    await api.override(activeCaseId, accountId, { newAction, reason, officerBadge: officer.badgeId }, token);
    if (version === sessionVersion.current) setRevision(current => current + 1);
  }, [activeCaseId, officer, token]);

  const downloadOfficialCaseReport = useCallback(async () => {
    if (!activeCaseId || !officer) throw new Error('An active case and officer session are required.');
    await api.report(activeCaseId, officer, token);
  }, [activeCaseId, officer, token]);

  const activeCaseSummary = cases.find(item => item.caseId === activeCaseId) ?? null;
  const value = useMemo<ForensicState>(() => ({
    officer, token, cases, activeCaseId, activeCaseSummary, loading, error, connection, revision,
    loginOfficer, logoutOfficer, refreshCases, retryConnection, createNewCase, switchCase, deleteCase,
    uploadStatements, overrideAccountAction, downloadOfficialCaseReport,
  }), [
    officer, token, cases, activeCaseId, activeCaseSummary, loading, error, connection, revision,
    loginOfficer, logoutOfficer, refreshCases, retryConnection, createNewCase, switchCase, deleteCase,
    uploadStatements, overrideAccountAction, downloadOfficialCaseReport,
  ]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useForensics() {
  const context = useContext(Context);
  if (!context) throw new Error('ForensicProvider is required.');
  return context;
}
