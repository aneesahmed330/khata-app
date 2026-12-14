export interface Recurring {
  key: string;
  name: string;
  category: string | null;
  amount: number;
  monthly: number;
  months: number;
  lastDate: string;
  usualDay: number;
  nextDue: string;
  paidThisMonth: boolean;
}

export interface Anomaly {
  kind: 'category-month' | 'category-week' | 'big-purchase';
  title: string;
  detail: string;
  amount: number;
  baseline: number;
  href: string;
}

export interface Forecast {
  spentSoFar: number;
  projected: number;
  everydayRemaining: number;
  recurringRemaining: number;
  lastMonthTotal: number;
  daysLeft: number;
  daysInMonth: number;
  actual: number[];
  path: number[];
}

export interface AnalyticsData {
  forecast: Forecast;
  anomalies: Anomaly[];
  comingUp: Recurring[];
  recurring: Recurring[];
  heat: { key: string; value: number; count: number }[];
  months: { key: string; label: string; value: number }[];
  weekdays: { label: string; total: number; days: number; avg: number }[];
}
