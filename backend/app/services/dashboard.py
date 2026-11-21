from __future__ import annotations

from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models as M
from ..core.calendar import month_days
from ..core.validator import validate
from . import snapshot as snap_svc


def dashboard(s: Session, month: str) -> dict:
    days = month_days(month)
    roster = snap_svc.get_roster(s, month)
    out = {
        "month": month,
        "employees": s.query(func.count(M.Employee.id)).scalar(),
        "brands": s.query(func.count(M.Brand.id)).scalar(),
        "pods": s.query(func.count(M.Pod.id)).scalar(),
        "processes": s.query(func.count(M.Process.id)).scalar(),
        "employees_on_leave": s.query(func.count(func.distinct(M.Leave.employee_id)))
        .filter(M.Leave.date >= days[0], M.Leave.date <= days[-1]).scalar(),
        "roster_status": roster.status if roster else "NONE",
        "roster_id": roster.id if roster else None,
        "coverage_pct": None, "unresolved_conflicts": None, "conflicts": None,
    }
    if roster:
        res = validate(snap_svc.load_snapshot(s, month))
        red, orange, yellow = res.count("RED"), res.count("ORANGE"), res.count("YELLOW")
        out.update(coverage_pct=res.total.pct, unresolved_conflicts=red + orange,
                   conflicts={"red": red, "orange": orange, "yellow": yellow})
    return out
