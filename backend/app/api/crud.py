"""Configuration CRUD. Thin on purpose: validation lives in Pydantic + a few integrity checks."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models as M
from ..db import get_session
from ..schemas import (AssignmentIn, BrandIn, EmployeeIn, HolidayIn, PodIn, ProcessIn, RequirementIn)

router = APIRouter()


def _row(o) -> dict:
    d = {c.name: getattr(o, c.name) for c in o.__table__.columns}
    for k, v in d.items():
        if hasattr(v, "value"):
            d[k] = v.value
        elif hasattr(v, "isoformat"):
            d[k] = v.isoformat()
    return d


def _commit(s: Session):
    try:
        s.commit()
    except IntegrityError as e:
        s.rollback()
        raise HTTPException(409, "Conflicts with existing data (duplicate or still referenced)") from e


def _get(s: Session, model, id_: int):
    o = s.get(model, id_)
    if not o:
        raise HTTPException(404, f"{model.__name__} not found")
    return o


def _need(s: Session, model, id_: int | None, label: str):
    if id_ is not None and not s.get(model, id_):
        raise HTTPException(422, f"{label} {id_} does not exist")


def _crud(path: str, model, schema, check=None, after=None, order=None):
    @router.get(f"/{path}", name=f"list_{path}")
    def list_(s: Session = Depends(get_session)):
        return [_row(o) for o in s.query(model).order_by(order or model.id)]

    @router.post(f"/{path}", status_code=201, name=f"create_{path}")
    def create(body: schema, s: Session = Depends(get_session)):
        if check:
            check(s, body, None)
        o = model(**body.model_dump())
        s.add(o)
        _commit(s)
        if after:
            after(s, o)
        return _row(o)

    @router.put(f"/{path}/{{id_}}", name=f"update_{path}")
    def update(id_: int, body: schema, s: Session = Depends(get_session)):
        o = _get(s, model, id_)
        if check:
            check(s, body, o)
        for k, v in body.model_dump().items():
            setattr(o, k, v)
        _commit(s)
        if after:
            after(s, o)
        return _row(o)

    @router.delete(f"/{path}/{{id_}}", status_code=204, name=f"delete_{path}")
    def delete_(id_: int, s: Session = Depends(get_session)):
        o = _get(s, model, id_)
        _cascade(s, model, id_)
        s.delete(o)
        _commit(s)


def _cascade(s: Session, model, id_: int):
    """Remove dependants so a delete never leaves dangling rows. The UI warns that the roster is affected."""
    if model is M.Employee:
        for m in (M.DailyAssignment, M.Leave, M.Assignment):
            s.execute(delete(m).where(m.employee_id == id_))
        s.query(M.Pod).filter(M.Pod.lead_employee_id == id_).update({"lead_employee_id": None})
    elif model is M.Process:
        for m in (M.Assignment, M.CoverageRequirement):
            s.execute(delete(m).where(m.process_id == id_))
    elif model is M.Brand:
        pids = [p for (p,) in s.query(M.Process.id).filter_by(brand_id=id_)]
        for m in (M.Assignment, M.CoverageRequirement):
            s.execute(delete(m).where(m.process_id.in_(pids)))
        s.execute(delete(M.DailyAssignment).where(M.DailyAssignment.brand_id == id_))
        s.execute(delete(M.Process).where(M.Process.brand_id == id_))
    elif model is M.Pod:
        if s.query(M.Employee).filter_by(pod_id=id_).count():
            raise HTTPException(409, "Pod still has employees. Move or remove them first.")


def _chk_employee(s, b: EmployeeIn, o):
    _need(s, M.Pod, b.pod_id, "Pod")


def _chk_pod(s, b: PodIn, o):
    if b.lead_employee_id is not None:
        e = s.get(M.Employee, b.lead_employee_id)
        if not e:
            raise HTTPException(422, "Lead employee does not exist")
        if o is not None and e.pod_id != o.id:
            raise HTTPException(422, "Lead must belong to this pod")


def _after_pod(s, p: M.Pod):
    # Keep Employee.is_pod_lead (what the solver reads) consistent with Pod.lead_employee_id.
    for e in s.query(M.Employee).filter_by(pod_id=p.id):
        e.is_pod_lead = e.id == p.lead_employee_id
    _commit(s)


def _chk_process(s, b: ProcessIn, o):
    _need(s, M.Brand, b.brand_id, "Brand")


def _chk_assign(s, b: AssignmentIn, o):
    _need(s, M.Employee, b.employee_id, "Employee")
    p = s.get(M.Process, b.process_id)
    if not p:
        raise HTTPException(422, "Process does not exist")
    if p.brand_id != b.brand_id:
        raise HTTPException(422, "Process does not belong to that brand")


def _chk_req(s, b: RequirementIn, o):
    _need(s, M.Process, b.process_id, "Process")
    if b.weekday is not None and b.on_date is not None:
        raise HTTPException(422, "Use either a weekday or a specific date, not both")


_crud("employees", M.Employee, EmployeeIn, _chk_employee)
_crud("pods", M.Pod, PodIn, _chk_pod, _after_pod)
_crud("brands", M.Brand, BrandIn)
_crud("processes", M.Process, ProcessIn, _chk_process)
_crud("assignments", M.Assignment, AssignmentIn, _chk_assign)
_crud("coverage-requirements", M.CoverageRequirement, RequirementIn, _chk_req)
_crud("holidays", M.Holiday, HolidayIn, order=M.Holiday.date)
