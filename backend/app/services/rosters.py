"""Roster lifecycle: generate, view, validate, publish, manual cell edits."""
from __future__ import annotations

from dataclasses import asdict
from datetime import date

from fastapi import HTTPException
from sqlalchemy.orm import Session

from .. import models as M
from ..config import settings
from ..core import candidates as cand
from ..core.calendar import required
from ..core.solver import Weights, solve
from ..core.types import Cell, ON_DUTY, Snapshot, Source, Status
from ..core.validator import Diff, Issue, ValidationResult, diff, validate
from . import snapshot as snap_svc

BLOCKING = ("RED", "ORANGE")


def weights() -> Weights:
    return Weights(settings.w_gap, settings.w_work_reward, settings.w_pref, settings.w_lead_work, settings.w_balance)


def issue_dict(snap: Snapshot, i: Issue) -> dict:
    return {
        "key": i.key, "type": i.type, "severity": i.severity, "date": i.date.isoformat(),
        "brand_id": i.brand_id, "brand": snap.brands.get(i.brand_id) if i.brand_id else None,
        "process_id": i.process_id, "process": snap.processes[i.process_id].name if i.process_id else None,
        "employee_id": i.employee_id, "employee": snap.employees[i.employee_id].name if i.employee_id else None,
        "required": i.required, "available": i.available, "reason": i.reason,
    }


def diff_dict(snap: Snapshot, df: Diff) -> dict:
    return {"coverage_before": df.coverage_before, "coverage_after": df.coverage_after,
            "added": [issue_dict(snap, i) for i in df.added], "removed": [issue_dict(snap, i) for i in df.removed]}


def get_or_404(s: Session, roster_id: int) -> M.Roster:
    r = s.get(M.Roster, roster_id)
    if not r:
        raise HTTPException(404, "Roster not found")
    return r


def counts(res: ValidationResult) -> dict:
    return {"gaps": res.count("RED"), "resource_conflicts": res.count("ORANGE"), "preference_violations": res.count("YELLOW"),
            "coverage_pct": res.total.pct}


def generate(s: Session, month: str) -> dict:
    snap = snap_svc.load_snapshot(s, month, with_cells=False)
    out = solve(snap, settings.solver_time_limit_s, settings.solver_seed, weights())
    if not out.ok:
        return {"result": "INFEASIBLE", "message": out.message, "solver_status": out.solver_status, "roster_id": None}
    roster = snap_svc.get_roster(s, month) or M.Roster(month=month)
    s.add(roster)
    s.flush()
    snap_svc.save_cells(s, roster, out.cells)
    res = validate(snap.with_cells(out.cells))
    c = counts(res)
    result = "FEASIBLE" if c["gaps"] == 0 and c["resource_conflicts"] == 0 else "CONFLICTS_FOUND"
    roster.status = M.RosterStatus.DRAFT
    roster.last_solve = {"result": result, "solver_status": out.solver_status, "seconds": round(out.seconds, 2), **c}
    s.commit()
    return {"result": result, "message": "", "solver_status": out.solver_status, "roster_id": roster.id,
            "seconds": round(out.seconds, 2), **c}


def roster_payload(s: Session, month: str) -> dict:
    snap = snap_svc.load_snapshot(s, month)
    roster = snap_svc.get_roster(s, month)
    base = {
        "month": month, "days": [d.isoformat() for d in snap.days],
        "holidays": {d.isoformat(): n for d, n in snap.holidays.items() if d in snap.days},
        "pods": [{"id": k, "name": v} for k, v in snap.pods.items()],
        "brands": [{"id": k, "name": v} for k, v in snap.brands.items()],
        "processes": [{"id": p.id, "brand_id": p.brand_id, "name": p.name, "calendar_type": p.cal.value} for p in snap.processes.values()],
        "employees": [{"id": e.id, "name": e.name, "pod_id": e.pod_id, "is_pod_lead": e.is_pod_lead,
                       "preferred_off_weekdays": list(e.preferred_off)} for e in snap.employees.values()],
        "assignments": [{"employee_id": e, "brand_id": b, "process_id": p} for e, b, p in sorted(snap.assignments)],
        "leaves": [{"employee_id": e, "date": d.isoformat(), "type": t.value} for (e, d), t in sorted(snap.leaves.items())],
    }
    if not roster:
        return {**base, "roster": None, "cells": [], "issues": [], "coverage": None, "kpis": None, "matrix": []}
    res = validate(snap)
    issues = []
    for i in res.issues:
        d = issue_dict(snap, i)
        if i.type == "COVERAGE_GAP":
            cs = cand.candidates_for_gap(snap, i.process_id, i.date)
            ok = [c for c in cs if c.passes]
            d["passing_backups"] = len(ok)
            d["resolution"] = f"Reassign {ok[0].name}" if ok else "No direct backup. Check alternatives"
        issues.append(d)
    matrix = []
    for pid, p in snap.processes.items():
        for day in snap.days:
            req = required(snap, pid, day)
            if req == 0:
                continue
            got = sum(1 for e in snap.eligible.get(pid, []) if (e, day) not in snap.leaves and (c := snap.cell(e, day))
                      and c.status == Status.WORK and c.brand_id == p.brand_id)
            matrix.append({"process_id": pid, "brand_id": p.brand_id, "date": day.isoformat(), "required": req, "available": got})
    scheduled = {c.employee_id for c in snap.cells if c.status in ON_DUTY}
    on_leave = {e for (e, _d) in snap.leaves}
    gaps = [i for i in issues if i["type"] == "COVERAGE_GAP"]
    kpis = {"coverage_pct": res.total.pct, "employees_scheduled": len(scheduled), "employees_total": len(snap.employees),
            "coverage_gaps": len(gaps), "employees_on_leave": len(on_leave),
            "pending_decisions": sum(1 for g in gaps if g["passing_backups"] > 0),
            "resource_conflicts": res.count("ORANGE"), "preference_violations": res.count("YELLOW")}
    return {
        **base,
        "roster": {"id": roster.id, "month": roster.month, "status": roster.status, "last_solve": roster.last_solve},
        "cells": [{"employee_id": c.employee_id, "date": c.date.isoformat(), "status": c.status.value, "brand_id": c.brand_id,
                   "calendar_off": c.calendar_off, "source": c.source.value} for c in snap.cells],
        "issues": issues, "kpis": kpis, "matrix": matrix,
        "coverage": {"total": asdict(res.total) | {"pct": res.total.pct},
                     "by_brand": {k: asdict(v) | {"pct": v.pct} for k, v in res.by_brand.items()},
                     "by_process": {k: asdict(v) | {"pct": v.pct} for k, v in res.by_process.items()}},
    }


def validate_roster(s: Session, roster_id: int) -> dict:
    roster = get_or_404(s, roster_id)
    snap = snap_svc.load_snapshot(s, roster.month)
    res = validate(snap)
    c = counts(res)
    clean = c["gaps"] == 0 and c["resource_conflicts"] == 0
    if clean and roster.status == M.RosterStatus.DRAFT:
        roster.status = M.RosterStatus.VALIDATED
    s.commit()
    return {"ok": clean, "status": roster.status, **c,
            "message": "No mandatory gaps or resource conflicts." if clean else
            f"{c['gaps']} coverage gap(s) and {c['resource_conflicts']} resource conflict(s) must be resolved first."}


def publish(s: Session, roster_id: int) -> dict:
    roster = get_or_404(s, roster_id)
    res = validate(snap_svc.load_snapshot(s, roster.month))
    c = counts(res)
    if c["gaps"] or c["resource_conflicts"]:
        raise HTTPException(409, f"Publish blocked: {c['gaps']} coverage gap(s), {c['resource_conflicts']} resource conflict(s) remain")
    roster.status = M.RosterStatus.PUBLISHED
    s.commit()
    return {"status": roster.status, **c}


def mark_draft(roster: M.Roster) -> None:
    # Why: any change after validation invalidates it.
    roster.status = M.RosterStatus.DRAFT


EDITABLE = (Status.WORK, Status.STANDBY, Status.WEEKLY_OFF)


def edit_cell(s: Session, roster_id: int, employee_id: int, day: date, status: Status, brand_id: int | None,
              preview: bool, confirm: bool) -> dict:
    roster = get_or_404(s, roster_id)
    snap = snap_svc.load_snapshot(s, roster.month)
    if employee_id not in snap.employees or day not in snap.days:
        raise HTTPException(404, "Employee or date not in this roster")
    block = None
    # Why: impossible edits are blocked outright; merely risky ones need an explicit confirm.
    if (employee_id, day) in snap.leaves:
        block = "Employee is on approved leave/comp-off that day. Remove the leave first."
    elif status not in EDITABLE:
        block = "Leave, comp-off and holiday cells are managed through Add leave and the holiday calendar."
    elif status == Status.WORK and brand_id is None:
        block = "Choose a brand for a WORK cell."
    elif status == Status.WORK and (employee_id, brand_id) not in snap.procs_of:
        block = f"{snap.employees[employee_id].name} is not eligible for {snap.brands.get(brand_id, 'that brand')}."
    new = Cell(employee_id, day, status, brand_id if status == Status.WORK else None, False, Source.MANUAL)
    before = validate(snap)
    if block:
        return {"blocked": True, "block_reason": block, "requires_confirm": False, "applied": False,
                "coverage_before": before.total.pct, "coverage_after": before.total.pct, "added": [], "removed": []}
    keep = [c for c in snap.cells if not (c.employee_id == employee_id and c.date == day)]
    proposed = snap.with_cells(keep + [new])
    df = diff(before, validate(proposed))
    risky = bool(df.new_blocking)
    out = {"blocked": False, "block_reason": None, "requires_confirm": risky, "applied": False, **diff_dict(proposed, df)}
    if preview:
        return out
    if risky and not confirm:
        raise HTTPException(409, {"message": "This edit creates issues. Confirm to apply.", **out})
    snap_svc.upsert_cell(s, roster, new)
    mark_draft(roster)
    s.commit()
    return {**out, "applied": True}
