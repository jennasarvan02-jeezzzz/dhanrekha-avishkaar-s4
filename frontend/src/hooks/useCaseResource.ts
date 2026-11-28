import { useEffect, useEffectEvent, useState } from 'react';
import { useForensics } from '../context/ForensicContext';
import { errorMessage } from '../lib/format';

interface Resource<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  retry: () => void;
}

interface Result<T> {
  key: string;
  version: string;
  data: T | null;
  error: string | null;
}

export function useCaseResource<T>(
  key: string | null,
  load: (options: { token: string | null; signal: AbortSignal }) => Promise<T>,
): Resource<T> {
  const { token, revision, connection } = useForensics();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const fetchResource = useEffectEvent(load);
  const version = [revision, attempt, connection].join(':');

  useEffect(() => {
    if (!key) return;
    const request = new AbortController();
    void fetchResource({ token, signal: request.signal }).then(data => {
      if (!request.signal.aborted) setResult({ key, version, data, error: null });
    }).catch((failure: unknown) => {
      if (!request.signal.aborted) setResult({ key, version, data: null, error: errorMessage(failure) });
    });
    return () => request.abort();
  }, [key, token, version]);

  const current = key && result?.key === key ? result : null;
  return {
    data: current?.data ?? null,
    loading: Boolean(key && current?.version !== version),
    error: current?.version === version ? current.error : null,
    retry: () => setAttempt(value => value + 1),
  };
}
