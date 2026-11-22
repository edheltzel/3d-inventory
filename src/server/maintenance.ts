import type { MaintenanceTaskUrgency } from '../shared/types.js';

export const DUE_SOON_THRESHOLD_DAYS = 7;

export function toIsoDateString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayIsoDate(now: Date = new Date()): string {
  return toIsoDateString(now);
}

export function parseIsoDate(dateStr: string): Date {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    throw new Error(`Invalid ISO date string: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDaysToIsoDate(dateStr: string, days: number): string {
  const date = parseIsoDate(dateStr);
  date.setUTCDate(date.getUTCDate() + Math.round(days));
  return toIsoDateString(date);
}

export function diffDaysBetweenIsoDates(fromDateStr: string, toDateStr: string): number {
  const from = parseIsoDate(fromDateStr);
  const to = parseIsoDate(toDateStr);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function computeMaintenanceUrgency(
  status: 'pending' | 'completed',
  dueDate: string,
  referenceDate: string = todayIsoDate()
): { urgency: MaintenanceTaskUrgency; daysUntilDue: number } {
  const daysUntilDue = diffDaysBetweenIsoDates(referenceDate, dueDate);

  if (status === 'completed') {
    return { urgency: 'completed', daysUntilDue };
  }
  if (daysUntilDue < 0) {
    return { urgency: 'overdue', daysUntilDue };
  }
  if (daysUntilDue <= DUE_SOON_THRESHOLD_DAYS) {
    return { urgency: 'due_soon', daysUntilDue };
  }
  return { urgency: 'upcoming', daysUntilDue };
}

export function computeNextTaskStateOnComplete(
  task: { intervalDays: number | null; dueDate: string },
  completedDateIso: string = todayIsoDate()
): { status: 'pending' | 'completed'; dueDate: string } {
  if (task.intervalDays && task.intervalDays > 0) {
    return {
      status: 'pending',
      dueDate: addDaysToIsoDate(completedDateIso, task.intervalDays),
    };
  }
  return {
    status: 'completed',
    dueDate: task.dueDate,
  };
}
