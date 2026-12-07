import { hexToRgb } from '../../shared/colors';

export function formatWeight(grams: number): string {
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${kg % 1 === 0 ? kg.toFixed(0) : kg.toFixed(2)} kg`;
  }
  return `${Math.round(grams)}g`;
}

export function formatShortDate(isoDateOrTimestamp: string): string {
  const datePart = isoDateOrTimestamp.slice(0, 10);
  const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDateOrTimestamp;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRelativeDue(daysUntilDue: number, status: 'pending' | 'completed'): string {
  if (status === 'completed') return 'Completed';
  if (daysUntilDue < -1) return `${Math.abs(daysUntilDue)} days overdue`;
  if (daysUntilDue === -1) return '1 day overdue';
  if (daysUntilDue === 0) return 'Due today';
  if (daysUntilDue === 1) return 'Due tomorrow';
  if (daysUntilDue <= 7) return `Due in ${daysUntilDue} days`;
  return `In ${daysUntilDue} days`;
}

export function todayLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isLightHex(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.72;
}

export const LOW_STOCK_FRACTION = 0.2;

export function remainingFraction(spool: { remainingWeightG: number; freshWeightG: number }): number {
  return spool.freshWeightG > 0 ? Math.min(1, spool.remainingWeightG / spool.freshWeightG) : 0;
}

export function isLowStock(spool: { remainingWeightG: number; freshWeightG: number }): boolean {
  return remainingFraction(spool) <= LOW_STOCK_FRACTION;
}
