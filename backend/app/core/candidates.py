"""Backup finder: every eligible employee for a gap, with a pass/fail reason and a rank."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from .rules import duty_map, rest_problems
from .types import Cell, LeaveType, Snapshot, Source, Status


@dataclass(frozen=True)
class Candidate:
    employee_id: int
    name: str
    pod_id: int
    passes: bool
    code: str            # AVAILABLE | ON_LEAVE | ALLOCATED_ELSEWHERE | REST_RULE | ALREADY_ON_BRAND
    reason: str
    standby: bool
    rank: tuple


def home_pod(snap: Snapshot, process_id: int) -> int | None:
    """Pod of the first non-lead assignee: the 'owning' team of the process."""
    elig = snap.eligible.get(process_id, [])
    for e in elig:
        if not snap.employees[e].is_pod_lead:
            return snap.employees[e].pod_id
    return snap.employees[elig[0]].pod_id if elig else None


def _workload(snap: Snapshot, e: int, d: date) -> int:
    n = 0
    for k in range(1, snap.tun.workload_lookback + 1):
        c = snap.cell(e, d - timedelta(days=k))
        if c and c.status == Status.WORK:
            n += 1
    return n


def evaluate(snap: Snapshot, e: int, brand_id: int, process_id: int, d: date, home: int | None) -> Candidate:
    emp = snap.employees[e]
    cell = snap.cell(e, d)

    def mk(passes, code, reason, standby=False):
        pref = 1 if d.weekday() in emp.preferred_off else 0
        rank = (0 if standby else 1, 0 if emp.pod_id == home else 1, _workload(snap, e, d), pref, e)
        return Candidate(e, emp.name, emp.pod_id, passes, code, reason, standby, rank)

    # Why: approved leave / comp-off is a hard block.
    lv = snap.leaves.get((e, d))
    if lv is not None:
        kind = "comp-off" if lv == LeaveType.COMP_OFF else "leave"
        return mk(False, "ON_LEAVE", f"Eligible, on approved {kind}")
    # Why: one brand per employee per day (spec rule 7).
    if cell and cell.status == Status.WORK:
        if cell.brand_id == brand_id:
            return mk(False, "ALREADY_ON_BRAND", "Eligible, already working this brand")
        return mk(False, "ALLOCATED_ELSEWHERE", f"Eligible, Already allocated to {snap.bname(cell.brand_id)}")
    # Why: moving someone onto duty must not take away their only rest day.
    before = rest_problems(snap, e, duty_map(snap, e))
    after = rest_problems(snap, e, duty_map(snap, e, {d: True}))
    if len(after) > len(before):
        return mk(False, "REST_RULE", "Eligible, would break rest rule")
    standby = bool(cell and cell.status == Status.STANDBY)
    note = " (standby)" if standby else " (moves off weekly off)" if cell and cell.status == Status.WEEKLY_OFF else ""
    return mk(True, "AVAILABLE", f"Eligible, Available{note}", standby)


def candidates_for_gap(snap: Snapshot, process_id: int, d: date) -> list[Candidate]:
    brand_id = snap.processes[process_id].brand_id
    home = home_pod(snap, process_id)
    cands = [evaluate(snap, e, brand_id, process_id, d, home) for e in snap.eligible.get(process_id, [])]
    # Rank: standby, same pod, lowest recent workload, no preference violation. Failing candidates last.
    return sorted(cands, key=lambda c: (not c.passes, c.rank))


def reassign_cell(c: Candidate, d: date, brand_id: int) -> Cell:
    return Cell(c.employee_id, d, Status.WORK, brand_id, False, Source.REPAIR)
