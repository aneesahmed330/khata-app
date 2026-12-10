import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from './api';
import { setCustomAppearance } from '../components/ui/Kit';
import { useAuth } from './AuthContext';

type Item = { name: string; icon: string | null; color: string | null };

const Ctx = createContext<{ version: number; refresh: () => Promise<void> }>({
  version: 0,
  refresh: async () => {},
});

/** Loads custom account/category icons once; screens call refresh() after edits. */
export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const ctx = await apiFetch<{ categories: Item[]; accounts: Item[] }>('/api/nl/context');
      setCustomAppearance(ctx.categories, ctx.accounts);
      setVersion(v => v + 1);
    } catch {
      // Defaults still render; next refresh retries.
    }
  }, []);
  const { loggedIn } = useAuth();
  useEffect(() => {
    if (loggedIn) refresh();
  }, [loggedIn, refresh]);
  return <Ctx.Provider value={{ version, refresh }}>{children}</Ctx.Provider>;
}

export function useAppearance() {
  return useContext(Ctx);
}
