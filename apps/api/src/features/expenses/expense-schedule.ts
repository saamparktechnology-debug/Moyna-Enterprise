import type { ExpenseFrequency } from '@erp/contracts';

const DAY_MS = 86_400_000;

function parseDateOnly(iso: string): { y: number; m: number; d: number } {
  const [y = 2026, m = 1, d = 1] = iso.split('-').map(Number);
  return { y, m, d };
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function formatDateOnly(year: number, month1To12: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month1To12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addMonthsClamped(iso: string, months: number, preferredDay?: number | null): string {
  const { y, m, d } = parseDateOnly(iso);
  const total = (y * 12 + (m - 1)) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (total % 12) + 1;
  const targetDay = Math.min(preferredDay ?? d, daysInMonth(targetYear, targetMonth));
  return formatDateOnly(targetYear, targetMonth, targetDay);
}

/** Computes the next due date strictly after `currentDueDate` for a recurring expense schedule. */
export function computeNextDueDate(
  currentDueDate: string,
  frequency: ExpenseFrequency,
  intervalDays?: number | null,
  dayOfMonth?: number | null,
): string {
  switch (frequency) {
    case 'WEEKLY': {
      const dt = new Date(`${currentDueDate}T00:00:00.000Z`);
      return new Date(dt.getTime() + 7 * DAY_MS).toISOString().slice(0, 10);
    }
    case 'CUSTOM_DAYS': {
      const step = Math.max(1, intervalDays ?? 30);
      const dt = new Date(`${currentDueDate}T00:00:00.000Z`);
      return new Date(dt.getTime() + step * DAY_MS).toISOString().slice(0, 10);
    }
    case 'MONTHLY':
      return addMonthsClamped(currentDueDate, 1, dayOfMonth);
    case 'QUARTERLY':
      return addMonthsClamped(currentDueDate, 3, dayOfMonth);
    case 'HALF_YEARLY':
      return addMonthsClamped(currentDueDate, 6, dayOfMonth);
    case 'YEARLY':
      return addMonthsClamped(currentDueDate, 12, dayOfMonth);
  }
}

/** Normalizes any recurring schedule amount into an estimated monthly equivalent for KPI display. */
export function monthlyEquivalent(
  amount: number,
  frequency: ExpenseFrequency,
  intervalDays?: number | null,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  switch (frequency) {
    case 'WEEKLY':
      return (amount * 52) / 12;
    case 'MONTHLY':
      return amount;
    case 'QUARTERLY':
      return amount / 3;
    case 'HALF_YEARLY':
      return amount / 6;
    case 'YEARLY':
      return amount / 12;
    case 'CUSTOM_DAYS': {
      const step = Math.max(1, intervalDays ?? 30);
      return (amount * 30) / step;
    }
  }
}
