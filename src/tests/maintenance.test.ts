import { describe, expect, it } from 'vitest';
import {
  addDaysToIsoDate,
  computeMaintenanceUrgency,
  computeNextTaskStateOnComplete,
} from '../server/maintenance.js';

describe('maintenance scheduling logic', () => {
  it('classifies overdue, due soon, upcoming, and completed tasks accurately', () => {
    const ref = '2026-11-22';

    expect(computeMaintenanceUrgency('pending', '2026-11-19', ref)).toEqual({
      urgency: 'overdue',
      daysUntilDue: -3,
    });
    expect(computeMaintenanceUrgency('pending', '2026-11-22', ref)).toEqual({
      urgency: 'due_soon',
      daysUntilDue: 0,
    });
    expect(computeMaintenanceUrgency('pending', '2026-11-29', ref)).toEqual({
      urgency: 'due_soon',
      daysUntilDue: 7,
    });
    expect(computeMaintenanceUrgency('pending', '2026-11-30', ref)).toEqual({
      urgency: 'upcoming',
      daysUntilDue: 8,
    });
    expect(computeMaintenanceUrgency('completed', '2026-11-10', ref)).toEqual({
      urgency: 'completed',
      daysUntilDue: -12,
    });
  });

  it('advances recurring task due dates on completion', () => {
    const next = computeNextTaskStateOnComplete(
      { intervalDays: 30, dueDate: '2026-11-18' },
      '2026-11-22'
    );
    expect(next).toEqual({
      status: 'pending',
      dueDate: '2026-12-22',
    });
  });

  it('marks one-off tasks completed without advancing due date', () => {
    const next = computeNextTaskStateOnComplete(
      { intervalDays: null, dueDate: '2026-11-25' },
      '2026-11-22'
    );
    expect(next).toEqual({
      status: 'completed',
      dueDate: '2026-11-25',
    });
  });

  it('adds days across month and year boundaries cleanly', () => {
    expect(addDaysToIsoDate('2026-12-20', 15)).toBe('2027-01-04');
  });
});
