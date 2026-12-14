import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, peekCache } from '../../lib/api';
import type { AnalyticsData } from './types';

const PATH = '/api/analytics';

/** Cached-first analytics payload; failures are swallowed so the sections just stay hidden. */
export function useAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(() =>
    peekCache<AnalyticsData>(PATH),
  );
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const reload = useCallback(async () => {
    try {
      const r = await apiFetch<AnalyticsData>(PATH);
      if (alive.current) setData(r);
    } catch {}
  }, []);
  return { analytics: data, reloadAnalytics: reload };
}
