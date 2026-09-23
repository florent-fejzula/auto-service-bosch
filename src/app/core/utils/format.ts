import { Timestamp } from 'firebase/firestore';

export type DateLike = Date | Timestamp | null | undefined;

export function toDate(value: DateLike): Date | null {
  if (!value) return null;
  return value instanceof Timestamp ? value.toDate() : value;
}

/** dd.MM.yyyy — the format both Albanian and Macedonian paperwork uses. */
export function formatDate(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function formatDateTime(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** yyyy-MM-dd, for <input type="date">. */
export function toDateInput(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDateInput(value: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function formatMoney(amount: number, currency: string): string {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const text = rounded.toLocaleString('de-DE', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return currency ? `${text} ${currency}` : text;
}

export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined) return '—';
  return `${km.toLocaleString('de-DE')} km`;
}

/**
 * Same calendar day N months later, clamped to the end of the month so
 * 31.01 + 1 month lands on 28/29.02 rather than spilling into March.
 */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

/** "SK-1234-AB" and "sk 1234 ab" are the same car. */
export function plateKey(plate: string): string {
  return plate.replace(/[\s\-.]/g, '').toUpperCase();
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/** Stable document id for a remembered part name. */
export function slugify(value: string): string {
  return (
    normalizeName(value)
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || 'x'
  );
}

export function startOfMonth(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Case- and accent-insensitive contains, for the client-side search boxes. */
export function foldText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Parses a number typed with either "," or "." as the decimal separator —
 * money in this app is displayed the "," way (see formatMoney's de-DE
 * locale), and a phone's own keyboard may offer only one of the two. Returns
 * null for an empty or not-yet-complete string ("", "-", "4,") rather than 0,
 * so a live re-render never snaps the field back to "0" while someone is
 * mid-way through typing a decimal.
 */
export function parseDecimal(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}
