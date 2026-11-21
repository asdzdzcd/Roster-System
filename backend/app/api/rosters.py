from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..core.types import Status
from ..db import get_session
from ..schemas import CellEditIn, GenerateIn, LeaveIn, ResolveIn
from ..services import conflicts as csvc
from ..services import dashboard as dsvc
from ..services import leaves as lsvc
from ..services import rosters as rsvc
from ..services.snapshot import get_roster
from ..seed import reset_demo

router = APIRouter()


@router.post("/rosters/generate")
def generate(body: GenerateIn, s: Session = Depends(get_session)):
    return rsvc.generate(s, body.month)


@router.get("/rosters/{month}")
def get_roster_by_month(month: str, s: Session = Depends(get_session)):
    return rsvc.roster_payload(s, month)


@router.patch("/rosters/{roster_id}/cells")
def patch_cell(roster_id: int, body: CellEditIn, preview: bool = Query(False), s: Session = Depends(get_session)):
    return rsvc.edit_cell(s, roster_id, body.employee_id, body.date, Status(body.status), body.brand_id, preview, body.confirm)


@router.post("/rosters/{roster_id}/validate")
def validate_(roster_id: int, s: Session = Depends(get_session)):
    return rsvc.validate_roster(s, roster_id)


@router.post("/rosters/{roster_id}/publish")
def publish(roster_id: int, s: Session = Depends(get_session)):
    return rsvc.publish(s, roster_id)


@router.get("/rosters/{roster_id}/conflicts")
def conflicts(roster_id: int, s: Session = Depends(get_session)):
    return csvc.list_conflicts(s, roster_id)


@router.get("/conflicts/{key}/alternatives")
def alternatives(key: str, roster_id: int = Query(...), s: Session = Depends(get_session)):
    return csvc.alternatives(s, key, roster_id)


@router.post("/conflicts/{key}/resolve")
def resolve(key: str, body: ResolveIn, s: Session = Depends(get_session)):
    return csvc.resolve(s, key, body.roster_id, body.action.upper(), body.employee_id, body.off_on, body.preview)


@router.get("/leaves")
def list_leaves(month: str | None = None, s: Session = Depends(get_session)):
    from .. import models as M
    q = s.query(M.Leave).order_by(M.Leave.date, M.Leave.employee_id)
    return [{"id": l.id, "employee_id": l.employee_id, "date": l.date.isoformat(), "type": l.type.value}
            for l in q if not month or l.date.isoformat().startswith(month)]


@router.post("/leaves", status_code=201)
def add_leave(body: LeaveIn, s: Session = Depends(get_session)):
    return lsvc.add_leave(s, body.employee_id, body.date, body.type)


@router.delete("/leaves/{leave_id}")
def delete_leave(leave_id: int, s: Session = Depends(get_session)):
    return lsvc.delete_leave(s, leave_id)


@router.get("/dashboard")
def dashboard(month: str = Query("2026-11", pattern=r"^\d{4}-\d{2}$"), s: Session = Depends(get_session)):
    return dsvc.dashboard(s, month)


@router.post("/demo/reset")
def demo_reset(s: Session = Depends(get_session)):
    reset_demo(s)
    return {"ok": True}


@router.get("/meta")
def meta():
    from ..config import settings
    return {"default_month": settings.default_month, "solver_time_limit_s": settings.solver_time_limit_s}


@router.get("/health")
def health():
    return {"status": "ok"}
