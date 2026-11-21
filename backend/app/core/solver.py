"""CP-SAT roster solver. Hard rules are constraints; required coverage is a huge penalty so we
always return the best roster plus an exact list of unmet slots (never a bare INFEASIBLE)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from ortools.sat.python import cp_model

from .calendar import closed_status, employee_open, is_operating, operating_for, required, weeks
from .types import Cell, LeaveType, Snapshot, Source, Status


@dataclass
class SolveOutput:
    ok: bool
    solver_status: str
    cells: list[Cell]
    seconds: float
    message: str = ""


@dataclass(frozen=True)
class Weights:
    gap: int = 10_000
    work_reward: int = 20
    pref: int = 15
    lead_work: int = 30
    balance: int = 2


def solve(snap: Snapshot, time_limit_s: float = 20.0, seed: int = 42, w: Weights = Weights()) -> SolveOutput:
    m = cp_model.CpModel()
    days = snap.days
    work: dict[tuple[int, date, int], cp_model.IntVar] = {}
    standby: dict[tuple[int, date], cp_model.IntVar] = {}
    duty: dict[tuple[int, date], cp_model.LinearExpr] = {}   # absent key = employee cannot be on duty (closed / leave)

    brands_of: dict[int, list[int]] = {}
    for (e, b) in sorted(snap.procs_of):
        brands_of.setdefault(e, []).append(b)

    for e, emp in sorted(snap.employees.items()):
        for d in days:
            if (e, d) in snap.leaves:
                continue                                   # Why: approved leave is never overridden
            terms = []
            for b in brands_of.get(e, []):
                if operating_for(snap, e, b, d):           # Why: no work on closed days
                    v = m.NewBoolVar(f"w_{e}_{d.day}_{b}")  # only eligible (employee, brand) pairs exist
                    work[e, d, b] = v
                    terms.append(v)
            if emp.is_pod_lead and employee_open(snap, e, d):
                standby[e, d] = m.NewBoolVar(f"s_{e}_{d.day}")   # Why: pod leads are the standby backup pool
                terms.append(standby[e, d])
            if terms:
                m.Add(sum(terms) <= 1)                     # Why: one brand per employee per day (rule 7)
                duty[e, d] = sum(terms)

    # Why: rest rule is mandatory - one rest day per full Mon-Sun week, capped consecutive run.
    for e, emp in snap.employees.items():
        for wk in weeks(days):
            if len(wk) >= snap.tun.rest_min_week_days and all((e, d) in duty for d in wk):
                m.Add(sum(duty[e, d] for d in wk) <= len(wk) - 1)
        n = emp.max_consec + 1
        for i in range(len(days) - n + 1):
            win = days[i:i + n]
            if all((e, d) in duty for d in win):
                m.Add(sum(duty[e, d] for d in win) <= n - 1)

    obj = []
    # Why: coverage is modelled as a very expensive shortfall so mandatory always beats preferences.
    for pid, proc in sorted(snap.processes.items()):
        for d in days:
            req = required(snap, pid, d)
            if req == 0:
                continue
            covered = [work[e, d, proc.brand_id] for e in snap.eligible.get(pid, []) if (e, d, proc.brand_id) in work]
            short = m.NewIntVar(0, req, f"short_{pid}_{d.day}")
            m.Add(short + sum(covered) >= req)
            obj.append(w.gap * short)

    # Soft: reward being on duty (= avoid unnecessary off days) except on preferred weekly-off weekdays,
    # where being on duty is penalised instead.
    for (e, d), expr in duty.items():
        pref = d.weekday() in snap.employees[e].preferred_off
        obj.append((w.pref if pref else -w.work_reward) * expr)
    # Soft: a backup (pod lead) working a brand costs more than standing by, so leads only work when needed.
    lead_load: dict[int, list] = {}
    for (e, d, b), v in work.items():
        if snap.employees[e].is_pod_lead:
            obj.append(w.lead_work * v)
            lead_load.setdefault(e, []).append(v)
    # Soft: balance backup workload.
    if lead_load:
        mx = m.NewIntVar(0, len(days), "maxload")
        for vs in lead_load.values():
            m.Add(sum(vs) <= mx)
        obj.append(w.balance * mx)
    m.Minimize(sum(obj))

    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = time_limit_s
    s.parameters.random_seed = seed
    s.parameters.num_workers = 4
    s.parameters.interleave_search = True
    s.parameters.max_deterministic_time = time_limit_s
    status = s.Solve(m)
    name = s.StatusName(status)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        msg = ("Hard rules contradict each other; no roster can satisfy them" if status == cp_model.INFEASIBLE
               else f"No solution found within {time_limit_s:g}s")
        return SolveOutput(False, name, [], s.WallTime(), msg)

    cells: list[Cell] = []
    for e in sorted(snap.employees):
        for d in days:
            lv = snap.leaves.get((e, d))
            if lv is not None:
                cells.append(Cell(e, d, Status.COMP_OFF if lv == LeaveType.COMP_OFF else Status.LEAVE))
                continue
            picked = next((b for b in brands_of.get(e, []) if (e, d, b) in work and s.Value(work[e, d, b])), None)
            if picked is not None:
                cells.append(Cell(e, d, Status.WORK, picked))
            elif (e, d) in standby and s.Value(standby[e, d]):
                cells.append(Cell(e, d, Status.STANDBY))
            elif not employee_open(snap, e, d):
                cells.append(Cell(e, d, closed_status(snap, d), None, True))     # calendar off: counts as rest
            else:
                cells.append(Cell(e, d, Status.WEEKLY_OFF, None, False))         # solver-chosen rest day
    return SolveOutput(True, name, cells, s.WallTime())
