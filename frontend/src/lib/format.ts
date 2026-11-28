import type { AccountRole, PaymentChannel, RecommendedAction, Transaction } from '../types/forensics';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const decimal = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

export const money = (value: number | null) => value === null ? '—' : currency.format(value);
export const number = (value: number | null) => value === null ? '—' : decimal.format(value);
export const minutes = (value: number | null) => value === null ? '—' : decimal.format(value) + ' min';
export function timestamp(value: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : dateTime.format(date) + ' IST';
}
export const ledgerTime = (transaction: Transaction) =>
  [transaction.date, transaction.time].filter(Boolean).join(' ') ||
  (Number.isFinite(transaction.timestampMs) ? timestamp(new Date(transaction.timestampMs).toISOString()) : '—');

export const channels: PaymentChannel[] = ['UPI', 'IMPS', 'NEFT', 'RTGS', 'ATM', 'OTHER'];
export const roleLabels: Record<AccountRole, string> = {
  VICTIM: 'Victim',
  SUSPECT_MULE: 'Suspected mule',
  INNOCENT_MERCHANT: 'Innocent merchant',
  EXIT_NODE: 'Exit node',
};
export const actionLabels: Record<RecommendedAction, string> = {
  FULL_ACCOUNT_RESTRICTION: 'Full account restriction',
  MICRO_LIEN_ONLY: 'Micro-lien only',
  NO_ACTION: 'No action',
};
export const actionOptions = Object.keys(actionLabels) as RecommendedAction[];
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'The request could not be completed.';
