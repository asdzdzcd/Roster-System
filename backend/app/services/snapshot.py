"""DB <-> pure-core bridge."""
from __future__ import annotations

from sqlalchemy.orm import Session

from .. import models as M
from ..config import settings
from ..core.calendar import month_days
from ..core.types import Cell, Employee, Process, Requirement, Snapshot, Tunables


def tunables() -> Tunables:
    return Tunables(settings.default_min_required, settings.rest_min_week_days, settings.workload_lookback_days)


def get_roster(s: Session, month: str) -> M.Roster | None:
    return s.query(M.Roster).filter_by(month=month).one_or_none()


def load_snapshot(s: Session, month: str, with_cells: bool = True) -> Snapshot:
    days = month_days(month)
    lo, hi = days[0], days[-1]
    roster = get_roster(s, month) if with_cells else None
    cells = ()
    if roster:
        cells = tuple(Cell(c.employee_id, c.date, c.status, c.brand_id, c.calendar_off, c.source)
                      for c in s.query(M.DailyAssignment).filter_by(roster_id=roster.id)
                      .order_by(M.DailyAssignment.employee_id, M.DailyAssignment.date))
    return Snapshot(
        month=month, days=days,
        employees={e.id: Employee(e.id, e.name, e.pod_id, e.is_pod_lead, tuple(e.preferred_off_weekdays or ()),
                                  e.max_consecutive_work_days) for e in s.query(M.Employee).order_by(M.Employee.id)},
        brands={b.id: b.name for b in s.query(M.Brand).order_by(M.Brand.id)},
        pods={p.id: p.name for p in s.query(M.Pod).order_by(M.Pod.id)},
        processes={p.id: Process(p.id, p.brand_id, p.name, p.calendar_type) for p in s.query(M.Process).order_by(M.Process.id)},
        assignments=frozenset((a.employee_id, a.brand_id, a.process_id) for a in s.query(M.Assignment)),
        holidays={h.date: h.name for h in s.query(M.Holiday)},
        requirements=tuple(Requirement(r.process_id, r.weekday, r.on_date, r.min_required)
                           for r in s.query(M.CoverageRequirement).order_by(M.CoverageRequirement.id)),
        leaves={(l.employee_id, l.date): l.type for l in s.query(M.Leave).filter(M.Leave.date >= lo, M.Leave.date <= hi)},
        cells=cells, tun=tunables(),
    )


def save_cells(s: Session, roster: M.Roster, cells) -> None:
    """Replace the roster's cells with the given list."""
    s.query(M.DailyAssignment).filter_by(roster_id=roster.id).delete()
    s.add_all(M.DailyAssignment(roster_id=roster.id, employee_id=c.employee_id, date=c.date, status=c.status,
                                brand_id=c.brand_id, calendar_off=c.calendar_off, source=c.source) for c in cells)
    s.flush()


def upsert_cell(s: Session, roster: M.Roster, c: Cell) -> None:
    row = s.query(M.DailyAssignment).filter_by(roster_id=roster.id, employee_id=c.employee_id, date=c.date).one_or_none()
    if row is None:
        row = M.DailyAssignment(roster_id=roster.id, employee_id=c.employee_id, date=c.date)
        s.add(row)
    row.status, row.brand_id, row.calendar_off, row.source = c.status, c.brand_id, c.calendar_off, c.source
