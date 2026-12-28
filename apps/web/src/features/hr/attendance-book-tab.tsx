//apps/web/src/features/hr/attendance-book-tab.tsx
import { useMemo, useState } from 'react';
import type { AttendanceBookCode, AttendanceBookResponse, Weekday } from '@erp/contracts';
import { Alert } from '@/components/alert';
import { DataTableToolbar } from '@/components/data-table/data-table-toolbar';
import { Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { Button } from '@/components/ui/button';
import { minutesText, thisMonth } from './hr-shared';
import { useAttendanceBook } from './use-hr';

const WEEKDAY_LETTER: Record<Weekday, string> = {
  MON: 'M',
  TUE: 'T',
  WED: 'W',
  THU: 'T',
  FRI: 'F',
  SAT: 'S',
  SUN: 'S',
};

const CODE_STYLES: Record<AttendanceBookCode, string> = {
  P: 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold',
  HD: 'bg-amber-50 text-amber-800 border-amber-200 font-semibold',
  O: 'bg-sky-50 text-sky-800 border-sky-200 font-semibold',
  L: 'bg-violet-50 text-violet-800 border-violet-200 font-medium',
  H: 'bg-teal-50 text-teal-800 border-teal-200 font-medium',
  W: 'bg-muted/60 text-muted-foreground border-border',
  A: 'bg-rose-50 text-rose-700 border-rose-200 font-semibold',
  '-': 'text-muted-foreground/50 border-transparent',
};

const CODE_LABELS: Record<AttendanceBookCode, string> = {
  P: 'Present',
  HD: 'Half day',
  O: 'Open punch',
  L: 'Leave',
  H: 'Holiday',
  W: 'Weekly off',
  A: 'Absent',
  '-': 'Not applicable',
};

function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(book: AttendanceBookResponse, rows: AttendanceBookResponse['rows']): void {
  const header = [
    'Employee Code',
    'Staff Name',
    'Department',
    'Designation',
    ...book.dates.map((d) => `${d.day} (${WEEKDAY_LETTER[d.weekday]})`),
    'Present',
    'Half Day',
    'Open',
    'Leave',
    'Absent',
    'Off',
    'Hours',
  ];
  const lines = [
    header.map(csvEscape).join(','),
    ...rows.map((row) =>
      [
        row.employeeCode,
        row.staffName,
        row.department ?? '',
        row.designation ?? '',
        ...row.days.map((cell) => cell.code),
        row.totals.present,
        row.totals.halfDay,
        row.totals.open,
        row.totals.leave,
        row.totals.absent,
        row.totals.off,
        (row.totals.workedMinutes / 60).toFixed(2),
      ]
        .map(csvEscape)
        .join(','),
    ),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `attendance-book-${book.month}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatMonthTitle(month: string): string {
  const [year, m] = month.split('-').map(Number);
  if (!year || !m) return month;
  return new Date(Date.UTC(year, m - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Monthly daily-record attendance register (attendance book) with weekday headers, totals, print and CSV export. */
export function AttendanceBookTab() {
  const [month, setMonth] = useState(thisMonth());
  const [search, setSearch] = useState('');
  const query = useAttendanceBook(month);

  const filteredRows = useMemo(() => {
    const rows = query.data?.rows ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (row) =>
        row.staffName.toLowerCase().includes(term) ||
        row.employeeCode.toLowerCase().includes(term) ||
        (row.department ?? '').toLowerCase().includes(term) ||
        (row.designation ?? '').toLowerCase().includes(term),
    );
  }, [query.data?.rows, search]);

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <DataTableToolbar
          onRefresh={query.refetch}
          refreshing={query.isFetching}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={!query.data || filteredRows.length === 0}
                onClick={() => {
                  if (query.data) downloadCsv(query.data, filteredRows);
                }}
              >
                Export CSV
              </Button>
              <Button
                variant="secondary"
                disabled={!query.data || filteredRows.length === 0}
                onClick={() => window.print()}
              >
                Print
              </Button>
            </div>
          }
        >
          <label className="space-y-1 text-sm font-medium">
            <span>Month</span>
            <Input
              type="month"
              aria-label="Attendance book month"
              className="w-full sm:w-44"
              value={month}
              onChange={(event) => setMonth(event.target.value || thisMonth())}
            />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Find staff</span>
            <Input
              type="search"
              aria-label="Find staff in attendance book"
              placeholder="Name, code or department"
              className="w-full sm:w-60"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </DataTableToolbar>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          Monthly attendance — {formatMonthTitle(month)}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {(['P', 'HD', 'O', 'L', 'H', 'W', 'A'] as const).map((code) => (
            <span
              key={code}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${CODE_STYLES[code]}`}
            >
              <span>{code}</span>
              <span className="font-normal">{CODE_LABELS[code]}</span>
            </span>
          ))}
        </div>
      </div>

      {query.isPending ? (
        <LoadingState label="Loading the attendance book…" rows={5} />
      ) : query.isError ? (
        <Alert tone="error">Could not load the monthly attendance book.</Alert>
      ) : !query.data || filteredRows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {search.trim()
            ? 'No staff matched that search in this month.'
            : 'No staff were employed in this month.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table
            aria-label="Monthly attendance book"
            className="w-full border-collapse text-xs"
          >
            <thead>
              <tr className="border-b bg-muted/40">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-10 min-w-[170px] border-r bg-muted/90 px-3 py-2 text-left font-semibold text-foreground"
                >
                  Staff
                </th>
                {query.data.dates.map((d) => (
                  <th
                    key={`wd-${d.date}`}
                    className={`min-w-[28px] border-r px-1 py-1 text-center font-semibold ${
                      d.weekday === 'SUN' ? 'bg-rose-50/60 text-rose-700' : 'text-muted-foreground'
                    }`}
                  >
                    {WEEKDAY_LETTER[d.weekday]}
                  </th>
                ))}
                <th rowSpan={2} className="border-l bg-muted/60 px-2 py-1 text-center font-semibold">
                  P
                </th>
                <th rowSpan={2} className="px-2 py-1 text-center font-semibold bg-muted/60">
                  HD
                </th>
                <th rowSpan={2} className="px-2 py-1 text-center font-semibold bg-muted/60">
                  L
                </th>
                <th rowSpan={2} className="px-2 py-1 text-center font-semibold bg-muted/60">
                  A
                </th>
                <th rowSpan={2} className="px-2 py-1 text-center font-semibold bg-muted/60">
                  Off
                </th>
                <th rowSpan={2} className="px-2 py-1 text-right font-semibold bg-muted/60">
                  Hours
                </th>
              </tr>
              <tr className="border-b bg-muted/20">
                {query.data.dates.map((d) => (
                  <th
                    key={`day-${d.date}`}
                    className={`border-r px-1 py-1 text-center font-medium ${
                      d.weekday === 'SUN' ? 'bg-rose-50/40 text-rose-700' : 'text-foreground'
                    }`}
                  >
                    {d.day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr key={row.staffId} className="border-b last:border-b-0 hover:bg-muted/20">
                  <td className="sticky left-0 z-10 border-r bg-card px-3 py-1.5">
                    <div className="font-medium text-foreground">{row.staffName}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {row.employeeCode}
                      {row.designation ? ` · ${row.designation}` : ''}
                    </div>
                  </td>
                  {row.days.map((cell) => {
                    const details = [
                      `${cell.date}: ${CODE_LABELS[cell.code]}`,
                      cell.workedMinutes > 0 ? minutesText(cell.workedMinutes) : null,
                      cell.note,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <td
                        key={cell.date}
                        title={details}
                        className={`border-r px-0.5 py-1 text-center ${CODE_STYLES[cell.code]}`}
                      >
                        {cell.code}
                      </td>
                    );
                  })}
                  <td className="border-l px-2 py-1.5 text-center font-semibold text-emerald-800">
                    {row.totals.present}
                  </td>
                  <td className="px-2 py-1.5 text-center font-medium text-amber-800">
                    {row.totals.halfDay}
                  </td>
                  <td className="px-2 py-1.5 text-center font-medium text-violet-800">
                    {row.totals.leave}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold text-rose-700">
                    {row.totals.absent}
                  </td>
                  <td className="px-2 py-1.5 text-center text-muted-foreground">
                    {row.totals.off}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-medium">
                    {row.totals.workedMinutes > 0 ? minutesText(row.totals.workedMinutes) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
