from datetime import date

from app.core.solver import solve
from app.core.types import CalType as C
from app.core.types import LeaveType, Status
from app.core.validator import validate

from .fixtures import make, sole


def run(snap):
    out = solve(snap, 20, 42)
    assert out.ok, out.message
    return out, validate(snap.with_cells(out.cells))


def test_single_employee_closed_sundays_is_feasible_and_sunday_is_rest():
    out, res = run(sole(C.EXCEPT_SUNDAY_AND_HOLIDAYS))
    assert res.total.pct == 100.0 and res.count("RED") == 0 and res.count("ORANGE") == 0
    sundays = [c for c in out.cells if c.date.weekday() == 6]
    assert all(c.status == Status.WEEKLY_OFF and c.calendar_off for c in sundays)      # closed day = rest, not moved


def test_sole_employee_365_no_backup_reports_shortfall():
    out, res = run(sole(C.ALL_365))
    gaps = [i for i in res.issues if i.type == "COVERAGE_GAP"]
    assert len(gaps) >= 4 and res.total.pct < 100            # one rest day per full week is unavoidable
    assert all("Asha" not in i.reason or "rest" in i.reason for i in gaps)
    assert all(i.reason for i in gaps)                        # every gap has a plain reason


def test_same_brand_with_backup_reaches_100():
    out, res = run(sole(C.ALL_365, backup=True))
    assert res.total.pct == 100.0 and res.count("RED") == 0
    assert any(c.status == Status.STANDBY and c.employee_id == 2 for c in out.cells)    # leads stand by when not needed


def test_leave_on_only_eligible_employee_gives_gap_with_reason():
    snap = sole(C.ALL_365, leave={(1, date(2026, 11, 20)): LeaveType.LEAVE})
    _, res = run(snap)
    gap = next(i for i in res.issues if i.type == "COVERAGE_GAP" and i.date.day == 20)
    assert "Only eligible employee Asha is on approved leave" in gap.reason


def test_multi_employee_one_on_leave_evaluated_per_process():
    # A lead is cross-trained on CS and ACC only: those processes survive rest days, NDR does not.
    emps = [(1, "E1", False, []), (2, "E2", False, []), (3, "E3", False, []), (4, "Lead", True, [])]
    procs = [(1, 1, "CS", C.ALL_EXCEPT_HOLIDAYS), (2, 1, "ACC", C.ALL_EXCEPT_HOLIDAYS), (3, 1, "NDR", C.ALL_EXCEPT_HOLIDAYS)]
    leave = {(3, date(2026, 11, d)): LeaveType.LEAVE for d in (16, 17)}
    snap = make(emps, procs, [(1, 1, 1), (2, 1, 2), (3, 1, 3), (4, 1, 1), (4, 1, 2)], leaves=leave)
    _, res = run(snap)
    gaps = [i for i in res.issues if i.type == "COVERAGE_GAP"]
    assert {i.process_id for i in gaps} == {3}                       # only NDR loses coverage; CS and ACC stay covered
    assert {16, 17} <= {i.date.day for i in gaps}
    assert res.by_process[1].pct == 100.0 and res.by_process[2].pct == 100.0 and res.by_process[3].pct < 100.0


def test_rest_rule_never_violated_and_deterministic():
    snap = sole(C.ALL_365, backup=True)
    a, ra = run(snap)
    b, _ = run(snap)
    assert a.cells == b.cells                                          # same input, same output
    assert not [i for i in ra.issues if i.type == "REST_VIOLATION"]


def test_calendar_closed_days_are_not_worked():
    snap = make([(1, "A", False, [])], [(1, 1, "CS", C.EXCEPT_SUNDAY_AND_HOLIDAYS)], [(1, 1, 1)],
                holidays={date(2026, 11, 11): "H"})
    out, res = run(snap)
    wed = next(c for c in out.cells if c.date.day == 11)
    assert wed.status == Status.HOLIDAY and wed.calendar_off
