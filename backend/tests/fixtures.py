"""Tiny hand-built scenarios. IDs are small ints; month is Nov 2026 (starts Sunday, 20 Nov = Friday)."""
from datetime import date

from app.core.calendar import month_days
from app.core.types import (CalType, Cell, Employee, LeaveType, Process, Requirement, Snapshot, Source, Status)

MONTH = "2026-11"
SUN8, WED11 = date(2026, 11, 8), date(2026, 11, 11)


def make(emps, procs, assigns, holidays=None, reqs=(), leaves=None, cells=(), brands=None):
    """emps: [(id, name, is_lead, preferred_off)], procs: [(id, brand_id, name, CalType)], assigns: [(e, b, p)]."""
    brand_ids = sorted({p[1] for p in procs})
    return Snapshot(
        month=MONTH, days=month_days(MONTH),
        employees={i: Employee(i, n, 1, lead, tuple(pref)) for i, n, lead, pref in emps},
        brands=brands or {b: f"Brand{b}" for b in brand_ids}, pods={1: "Pod"},
        processes={i: Process(i, b, n, c) for i, b, n, c in procs},
        assignments=frozenset(assigns), holidays=holidays or {},
        requirements=tuple(Requirement(p, wd, d, n) for p, wd, d, n in reqs),
        leaves=leaves or {}, cells=tuple(cells))


def work(e, d, b):
    return Cell(e, date(2026, 11, d), Status.WORK, b)


def sole(cal, backup=False, leave=None):
    """One brand (id 1), one process, one dedicated employee A(1), optional pod-lead backup B(2)."""
    emps = [(1, "Asha", False, [])] + ([(2, "Bela", True, [])] if backup else [])
    assigns = [(1, 1, 1)] + ([(2, 1, 1)] if backup else [])
    return make(emps, [(1, 1, "CS", cal)], assigns, leaves=leave)
