"""Weekly-off swap: second-line fix when no plain reassignment works."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from .calendar import weeks
from .types import Cell, ON_DUTY, Snapshot, Source, Status
from .validator import Diff, diff, validate


@dataclass
class Swap:
    employee_id: int
    employee_name: str
    work_on: date          # the solver weekly-off day that becomes WORK
    off_on: date           # the day the weekly off moves to
    cells: list[Cell]
    diff: Diff


def propose_swaps(snap: Snapshot, process_id: int, d: date) -> list[Swap]:
    """Why: a qualified person on a SOLVER weekly off can swap that off to another day in the same week.
    Accepted only if the validator shows no new critical or resource issue. Calendar-off days never move."""
    brand_id = snap.processes[process_id].brand_id
    before = validate(snap)
    week = next(w for w in weeks(snap.days) if d in w)
    out: list[Swap] = []
    for e in snap.eligible.get(process_id, []):
        c = snap.cell(e, d)
        if not c or c.status != Status.WEEKLY_OFF or c.calendar_off or c.source != Source.SOLVER:
            continue
        if (e, d) in snap.leaves:
            continue
        for d2 in week:
            c2 = snap.cell(e, d2)
            if d2 == d or not c2 or c2.status not in ON_DUTY:
                continue
            new = [Cell(e, d, Status.WORK, brand_id, False, Source.REPAIR),
                   Cell(e, d2, Status.WEEKLY_OFF, None, False, Source.REPAIR)]
            keep = [x for x in snap.cells if not (x.employee_id == e and x.date in (d, d2))]
            after = validate(snap.with_cells(keep + new))
            df = diff(before, after)
            fixes = any(i.type == "COVERAGE_GAP" and i.process_id == process_id and i.date == d for i in df.removed)
            if fixes and not df.new_blocking:
                out.append(Swap(e, snap.employees[e].name, d, d2, new, df))
    return out
