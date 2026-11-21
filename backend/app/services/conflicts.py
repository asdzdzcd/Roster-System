"""Conflict engine: candidates, alternatives (weekly-off swap), resolve with before/after preview."""
from __future__ import annotations

from datetime import date

from fastapi import HTTPException
from sqlalchemy.orm import Session

from .. import models as M
from ..core import candidates as cand
from ..core.repair import propose_swaps
from ..core.types import Cell, Snapshot, Source, Status
from ..core.validator import Issue, diff, validate
from . import snapshot as snap_svc
from .rosters import diff_dict, get_or_404, issue_dict, mark_draft

RESOLVED_MSG = "All hard constraints satisfied. Coverage restored to 100%."


def find_issue(snap: Snapshot, key: str) -> Issue:
    for i in validate(snap).issues:
        if i.key == key:
            return i
    raise HTTPException(404, "Conflict not found (it may already be resolved)")


def list_conflicts(s: Session, roster_id: int) -> list[dict]:
    roster = get_or_404(s, roster_id)
    snap = snap_svc.load_snapshot(s, roster.month)
    out = []
    for i in validate(snap).issues:
        d = issue_dict(snap, i)
        if i.type == "COVERAGE_GAP":
            ok = [c for c in cand.candidates_for_gap(snap, i.process_id, i.date) if c.passes]
            d["passing_backups"] = len(ok)
            d["resolution"] = f"Reassign {ok[0].name}" if ok else "No direct backup. Check alternatives"
        else:
            d["resolution"] = "Edit the cell on the Roster" if i.severity == "ORANGE" else "Optional. Preference only"
        out.append(d)
    return out


def _cand_dict(snap: Snapshot, c: cand.Candidate, gap: Issue) -> dict:
    out = {"employee_id": c.employee_id, "name": c.name, "pod": snap.pods[c.pod_id], "passes": c.passes,
           "code": c.code, "reason": c.reason, "standby": c.standby, "preview": None}
    if c.passes:
        new = cand.reassign_cell(c, gap.date, gap.brand_id)
        keep = [x for x in snap.cells if not (x.employee_id == c.employee_id and x.date == gap.date)]
        proposed = snap.with_cells(keep + [new])
        out["preview"] = diff_dict(proposed, diff(validate(snap), validate(proposed)))
    return out


def alternatives(s: Session, key: str, roster_id: int) -> dict:
    roster = get_or_404(s, roster_id)
    snap = snap_svc.load_snapshot(s, roster.month)
    gap = find_issue(snap, key)
    base = {"gap": issue_dict(snap, gap)}
    if gap.type != "COVERAGE_GAP":
        return {**base, "state": "MANUAL", "candidates": [], "swaps": [],
                "message": "No automated resolution for this issue type. Adjust the cell on the Roster."}
    cands = cand.candidates_for_gap(snap, gap.process_id, gap.date)
    cd = [_cand_dict(snap, c, gap) for c in cands]
    swaps = []
    if not any(c.passes for c in cands):                       # reassign first, swap second
        for sw in propose_swaps(snap, gap.process_id, gap.date):
            swaps.append({"employee_id": sw.employee_id, "name": sw.employee_name, "work_on": sw.work_on.isoformat(),
                          "off_on": sw.off_on.isoformat(),
                          "reason": f"{sw.employee_name} works {sw.work_on:%d %b} and takes the weekly off on {sw.off_on:%d %b}",
                          "preview": diff_dict(snap, sw.diff)})
    state = "REASSIGN" if any(c.passes for c in cands) else "SWAP" if swaps else "UNRESOLVABLE"
    msg = {"REASSIGN": "Backups are available. Reassign one of them.",
           "SWAP": "Nobody can take the slot directly, but a weekly-off swap keeps all hard rules intact.",
           "UNRESOLVABLE": "UNRESOLVABLE: " + gap.reason + ". No weekly-off swap passes validation. Needs a manager decision "
                           "(add an eligible employee, change the requirement, or move leave)."}[state]
    return {**base, "state": state, "candidates": cd, "swaps": swaps, "message": msg}


def resolve(s: Session, key: str, roster_id: int, action: str, employee_id: int | None, off_on: date | None,
            preview: bool) -> dict:
    roster = get_or_404(s, roster_id)
    snap = snap_svc.load_snapshot(s, roster.month)
    if action == "KEEP":
        return {"applied": False, "kept": True, "message": "Left unresolved. The conflict stays open and Publish remains blocked."}
    gap = find_issue(snap, key)
    if gap.type != "COVERAGE_GAP":
        raise HTTPException(400, "Only coverage gaps can be resolved automatically")
    if employee_id is None:
        raise HTTPException(422, "employee_id is required")
    if action == "REASSIGN":
        c = next((c for c in cand.candidates_for_gap(snap, gap.process_id, gap.date) if c.employee_id == employee_id), None)
        if not c or not c.passes:
            raise HTTPException(409, "That employee cannot take this slot: " + (c.reason if c else "not eligible"))
        new_cells = [cand.reassign_cell(c, gap.date, gap.brand_id)]
    elif action == "SWAP":
        sw = next((x for x in propose_swaps(snap, gap.process_id, gap.date)
                   if x.employee_id == employee_id and (off_on is None or x.off_on == off_on)), None)
        if not sw:
            raise HTTPException(409, "That weekly-off swap is not valid")
        new_cells = sw.cells
    else:
        raise HTTPException(422, "action must be REASSIGN, SWAP or KEEP")
    touched = {(x.employee_id, x.date) for x in new_cells}
    proposed = snap.with_cells([x for x in snap.cells if (x.employee_id, x.date) not in touched] + new_cells)
    after = validate(proposed)
    df = diff(validate(snap), after)
    # Why: the validator re-checks every action before it is applied.
    if df.new_blocking:
        raise HTTPException(409, "Validation failed: " + "; ".join(i.reason for i in df.new_blocking))
    out = {"applied": False, **diff_dict(proposed, df)}
    if preview:
        return out
    for x in new_cells:
        snap_svc.upsert_cell(s, roster, x)
    mark_draft(roster)
    s.commit()
    clean = after.total.pct == 100.0 and after.count("RED") == 0 and after.count("ORANGE") == 0
    return {**out, "applied": True,
            "message": RESOLVED_MSG if clean else f"Applied. Coverage is now {after.total.pct}%. {after.count('RED')} gap(s) remain."}
