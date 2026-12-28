import { describe, expect, it } from 'vitest';
import { computeNextDueDate, monthlyEquivalent } from './expense-schedule.js';

describe('expense recurrence schedule', () => {
  it('clamps month-end dates safely across February and 30-day months', () => {
    expect(computeNextDueDate('2026-01-31', 'MONTHLY', null, 31)).toBe('2026-02-28');
    expect(computeNextDueDate('2026-02-28', 'MONTHLY', null, 31)).toBe('2026-03-31');
    expect(computeNextDueDate('2026-03-31', 'MONTHLY', null, 31)).toBe('2026-04-30');
  });

  it('handles weekly, quarterly, yearly, and custom day intervals', () => {
    expect(computeNextDueDate('2026-12-01', 'WEEKLY')).toBe('2026-12-08');
    expect(computeNextDueDate('2026-01-15', 'QUARTERLY', null, 15)).toBe('2026-04-15');
    expect(computeNextDueDate('2026-05-10', 'HALF_YEARLY', null, 10)).toBe('2026-11-10');
    expect(computeNextDueDate('2026-06-01', 'YEARLY', null, 1)).toBe('2027-06-01');
    expect(computeNextDueDate('2026-12-01', 'CUSTOM_DAYS', 45)).toBe('2027-01-15');
  });

  it('calculates monthly equivalent commitment accurately', () => {
    expect(monthlyEquivalent(12000, 'MONTHLY')).toBeCloseTo(12000);
    expect(monthlyEquivalent(12000, 'YEARLY')).toBeCloseTo(1000);
    expect(monthlyEquivalent(9000, 'QUARTERLY')).toBeCloseTo(3000);
    expect(monthlyEquivalent(1000, 'CUSTOM_DAYS', 15)).toBeCloseTo(2000);
  });
});
