"""Leave / comp-off changes and their impact on an already generated roster."""
from __future__ import annotations

from datetime import date

from fastapi import HTTPException
from sqlalchemy.orm import Session

from .. import models as M
from ..core.types import Cell, LeaveType, Source, Status
from ..core.validator import diff, validate
from . import snapshot as snap_svc
from .rosters import diff_dict, mark_draft


def _impact(s: Session, month: str, before_snap, d: date, employee_id: int) -> dict:
    roster = snap_svc.get_roster(s, month)
    if not roster:
        return {"roster_exists": False, "coverage_before": None, "coverage_after": None, "new_gaps": [], "added": [], "removed": [],
                "other_dates": [], "affected_brands": []}
    after_snap = snap_svc.load_snapshot(s, month)
    df = diff(validate(before_snap), validate(after_snap))
    dd = diff_dict(after_snap, df)
    gaps = [i for i in dd["added"] if i["type"] == "COVERAGE_GAP"]
    return {"roster_exists": True, "roster_status": roster.status, **dd, "new_gaps": gaps,
            # Does the loss spill onto other days or other brands?
            "other_dates": sorted({i["date"] for i in gaps if i["date"] != d.isoformat()}),
            "affected_brands": sorted({i["brand"] for i in gaps})}


def add_leave(s: Session, employee_id: int, d: date, ltype: LeaveType) -> dict:
    if not s.get(M.Employee, employee_id):
        raise HTTPException(404, "Employee not found")
    month = f"{d.year:04d}-{d.month:02d}"
    before = snap_svc.load_snapshot(s, month)
    row = s.query(M.Leave).filter_by(employee_id=employee_id, date=d).one_or_none()
    if row:
        row.type = ltype
    else:
        row = M.Leave(employee_id=employee_id, date=d, type=ltype)
        s.add(row)
    roster = snap_svc.get_roster(s, month)
    if roster:
        # Why: approved leave overwrites that day's cell; the validator then shows any coverage that was lost.
        snap_svc.upsert_cell(s, roster, Cell(employee_id, d, Status.COMP_OFF if ltype == LeaveType.COMP_OFF else Status.LEAVE,
                                             None, False, Source.MANUAL))
        mark_draft(roster)
    s.flush()
    out = _impact(s, month, before, d, employee_id)
    s.commit()
    return {"leave": {"id": row.id, "employee_id": employee_id, "date": d.isoformat(), "type": ltype.value}, "impact": out}


def delete_leave(s: Session, leave_id: int) -> dict:
    row = s.get(M.Leave, leave_id)
    if not row:
        raise HTTPException(404, "Leave not found")
    d, e = row.date, row.employee_id
    month = f"{d.year:04d}-{d.month:02d}"
    before = snap_svc.load_snapshot(s, month)
    s.delete(row)
    roster = snap_svc.get_roster(s, month)
    if roster:
        c = before.cell(e, d)
        if c and c.status in (Status.LEAVE, Status.COMP_OFF):
            snap_svc.upsert_cell(s, roster, Cell(e, d, Status.WEEKLY_OFF, None, False, Source.MANUAL))   # assumption 9
        mark_draft(roster)
    s.flush()
    out = _impact(s, month, before, d, e)
    s.commit()
    return {"deleted": leave_id, "impact": out}
