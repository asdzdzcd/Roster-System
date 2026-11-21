"""Operating-calendar logic. A brand's calendar is NOT an employee's schedule (spec rule 4)."""
from __future__ import annotations

from datetime import date, timedelta

from .types import CalType, Snapshot, Status

SUNDAY = 6


def month_days(month: str) -> tuple[date, ...]:
    y, m = (int(x) for x in month.split("-"))
    d = date(y, m, 1)
    out = []
    while d.month == m:
        out.append(d)
        d += timedelta(days=1)
    return tuple(out)


def is_operating(cal: CalType, d: date, holidays: dict[date, str]) -> bool:
    # Why: the three client calendar types from the brief; holidays only close non-365 processes.
    if cal == CalType.ALL_365:
        return True
    if d in holidays:
        return False
    if cal == CalType.EXCEPT_SUNDAY_AND_HOLIDAYS and d.weekday() == SUNDAY:
        return False
    return True


def required(snap: Snapshot, process_id: int, d: date) -> int:
    """Required headcount for a process on a date. 0 if the process is closed that day."""
    proc = snap.processes[process_id]
    if not is_operating(proc.cal, d, snap.holidays):
        return 0
    # Why: priority date > weekday > default, so a one-off peak day overrides a weekday rule.
    by_date = by_weekday = default = None
    for r in snap.requirements:
        if r.process_id != process_id:
            continue
        if r.on_date == d:
            by_date = r.min_required
        elif r.on_date is None and r.weekday == d.weekday():
            by_weekday = r.min_required
        elif r.on_date is None and r.weekday is None:
            default = r.min_required
    for v in (by_date, by_weekday, default):
        if v is not None:
            return v
    return snap.tun.default_min_required


def operating_for(snap: Snapshot, employee_id: int, brand_id: int, d: date) -> bool:
    """True if at least one process the employee holds for this brand is operating that day."""
    return any(is_operating(snap.processes[p].cal, d, snap.holidays)
               for p in snap.procs_of.get((employee_id, brand_id), []))


def employee_open(snap: Snapshot, employee_id: int, d: date) -> bool:
    """False when ALL of the employee's brands are closed that day (the closed day is rest)."""
    return any(operating_for(snap, employee_id, b, d)
               for (e, b) in snap.procs_of if e == employee_id)


def closed_status(snap: Snapshot, d: date) -> Status:
    # Why: a public holiday shows as HOLIDAY; otherwise the calendar closure is a Sunday weekly off.
    return Status.HOLIDAY if d in snap.holidays else Status.WEEKLY_OFF


def weeks(days: tuple[date, ...]) -> list[list[date]]:
    """Mon-Sun weeks restricted to the month's days."""
    out: list[list[date]] = []
    for d in days:
        if not out or d.weekday() == 0:
            out.append([])
        out[-1].append(d)
    return out
