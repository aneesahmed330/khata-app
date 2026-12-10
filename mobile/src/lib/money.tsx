import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const HIDE_KEY = 'khata:hideBalances';
export const MASK = '••••••';

/** 1234567 -> "12,34,567" (lakh/crore grouping). */
export function groupIndian(whole: string): string {
  if (whole.length <= 3) return whole;
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/** "Rs 2,000" / "Rs 2,000.50" — decimals only when there are paise. */
export function rs(amount: number, opts: { sign?: boolean; prefix?: boolean } = {}): string {
  const { sign = false, prefix = true } = opts;
  const abs = Math.abs(amount);
  const [w, d] = abs.toFixed(2).split('.');
  const body = groupIndian(w!) + (d === '00' ? '' : `.${d}`);
  const s = amount < 0 ? '−' : sign && amount > 0 ? '+' : '';
  return `${s}${prefix ? 'Rs ' : ''}${body}`;
}

/** Whole rupees, no paise. */
export function rsWhole(amount: number, opts: { sign?: boolean; prefix?: boolean } = {}): string {
  return rs(Math.round(amount), opts);
}

/** "Today" / "Yesterday" / "Mon, 8 Dec" / "8 Dec 2025" — never raw ISO. */
export function friendlyDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso) : iso;
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const sameYear = d.getFullYear() === today.getFullYear();
  if (diff > 1 && diff < 7) {
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  return d.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

interface HideState {
  hidden: boolean;
  setHidden: (v: boolean) => void;
  /** Returns MASK when amounts are hidden. */
  show: (text: string) => string;
}

const HideContext = createContext<HideState | null>(null);

export function HideAmountsProvider({ children }: { children: React.ReactNode }) {
  const [hidden, setHiddenState] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(HIDE_KEY).then(v => setHiddenState(v === 'true'));
  }, []);
  function setHidden(v: boolean) {
    setHiddenState(v);
    AsyncStorage.setItem(HIDE_KEY, String(v));
  }
  return (
    <HideContext.Provider value={{ hidden, setHidden, show: t => (hidden ? MASK : t) }}>
      {children}
    </HideContext.Provider>
  );
}

export function useHideAmounts(): HideState {
  const ctx = useContext(HideContext);
  if (!ctx) throw new Error('useHideAmounts must be used within HideAmountsProvider');
  return ctx;
}
