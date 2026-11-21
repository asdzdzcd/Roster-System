"""Rest-rule helpers shared by validator, backup finder and solver tests."""
from __future__ import annotations

from datetime import date

from .calendar import weeks
from .types import ON_DUTY, Snapshot


def duty_map(snap: Snapshot, employee_id: int, override: dict[date, bool] | None = None) -> dict[date, bool]:
    out = {}
    for d in snap.days:
        c = snap.cell(employee_id, d)
        out[d] = bool(c and c.status in ON_DUTY)
    if override:
        out.update(override)
    return out


def rest_problems(snap: Snapshot, employee_id: int, duty: dict[date, bool]) -> list[tuple[date, str]]:
    """Why: staff need rest. Every full Mon-Sun week needs a rest day and no run may exceed max_consecutive."""
    emp = snap.employees[employee_id]
    out: list[tuple[date, str]] = []
    for w in weeks(snap.days):
        if len(w) >= snap.tun.rest_min_week_days and all(duty[d] for d in w):
            out.append((w[-1], f"no rest day in week of {w[0]:%d %b}"))
    run = 0
    for d in snap.days:
        run = run + 1 if duty[d] else 0
        if run == emp.max_consec + 1:
            out.append((d, f"more than {emp.max_consec} consecutive work days"))
    return out
