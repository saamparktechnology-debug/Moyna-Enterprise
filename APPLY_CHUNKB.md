# Chunk B Overlay — HR Admin Self-Punch, Punch Clash Fix & Monthly Attendance Book

No database migration is required for Chunk B.

## Included Changes (11 files)
1. **Allow Admin to punch/correct their own attendance:**
   - Removed the `!auth.isSuperAdmin` self-block in `AttendanceService.correct` and `AttendanceService.assertPunchAllowed` so admins with `hr.manage` / `attendance.edit_punches` can record and edit their own punches and attendance (all changes remain audited).
2. **HR Punching Fix (#9):**
   - Clash error timestamps are now formatted in India time (`DD-MM-YYYY HH:mm IST`) instead of raw UTC ISO strings.
   - A stale open punch from an earlier day no longer blocks adding or editing a closed punch on another day (simultaneous open punches and true overlaps remain blocked).
   - `GET /attendance/punches` now also returns `openPunches`, and `PunchesTab` displays an **Open punches needing checkout** banner with a one-click **Close punch** button.
3. **Monthly Attendance Book (#10):**
   - Added `GET /attendance/book?month=YYYY-MM` returning the daily attendance register (`P`, `HD`, `O`, `L`, `H`, `W`, `A`, `-`) with weekday headers and per-staff monthly totals.
   - Added the **Attendance book** tab in HR with month picker, staff search, color-coded daily cells with hover tooltips, monthly totals, **Print**, and **Export CSV**.

## Apply & Verify (PowerShell)
```powershell
Expand-Archive -Path "$HOME\Downloads\Moyna-Enterprise-ChunkB-Overlay.zip" -DestinationPath "D:\Saampark\Moyna-Enterprise for local" -Force
cd "D:\Saampark\Moyna-Enterprise for local"
pnpm build:packages
pnpm typecheck
pnpm --filter @erp/web test -- hr.test.tsx
```
