from datetime import date

from app.core.types import CalType as C
from app.core.types import Cell, LeaveType, Source, Status
from app.core.validator import validate

from .fixtures import make, sole, work


def types(res):
    return {i.type for i in res.issues}


def full_month(e, b, skip=()):
    return [work(e, d, b) for d in range(1, 31) if d not in skip]


def test_coverage_gap_is_red_with_required_and_available():
    s = sole(C.ALL_365).with_cells([])
    res = validate(s)
    gap = res.issues[0]
    assert gap.type == "COVERAGE_GAP" and gap.severity == "RED" and gap.required == 1 and gap.available == 0
    assert res.total.pct == 0.0


def test_full_coverage_is_100_percent():
    # works every day except one rest day per full week
    cells = full_month(1, 1, skip=(7, 14, 21, 28))
    s = sole(C.ALL_365, backup=True).with_cells(cells + [work(2, d, 1) for d in (7, 14, 21, 28)])
    res = validate(s)
    assert res.total.pct == 100.0 and not res.count("RED")


def test_working_on_leave():
    s = sole(C.ALL_365, leave={(1, date(2026, 11, 3)): LeaveType.LEAVE}).with_cells([work(1, 3, 1)])
    assert "WORKING_ON_LEAVE" in types(validate(s))


def test_ineligible_assignment():
    s = make([(1, "A", False, [])], [(1, 1, "CS", C.ALL_365), (2, 2, "CS", C.ALL_365)], [(1, 1, 1)],
             brands={1: "B1", 2: "B2"}).with_cells([work(1, 3, 2)])
    assert "INELIGIBLE_ASSIGNMENT" in types(validate(s))


def test_double_booking_detected_on_raw_cells():
    s = make([(1, "A", False, [])], [(1, 1, "CS", C.ALL_365), (2, 2, "CS", C.ALL_365)], [(1, 1, 1), (1, 2, 2)],
             brands={1: "B1", 2: "B2"}).with_cells([work(1, 3, 1), work(1, 3, 2)])
    assert "DOUBLE_BOOKING" in types(validate(s))


def test_working_on_closed_day():
    s = sole(C.EXCEPT_SUNDAY_AND_HOLIDAYS).with_cells([work(1, 8, 1)])      # Sunday
    assert "WORKING_ON_CLOSED_DAY" in types(validate(s))


def test_rest_violation_week_and_consecutive():
    s = sole(C.ALL_365).with_cells(full_month(1, 1))                       # 30 days straight
    issues = [i for i in validate(s).issues if i.type == "REST_VIOLATION"]
    assert any("consecutive" in i.reason for i in issues) and any("no rest day" in i.reason for i in issues)
    assert all(i.severity == "ORANGE" for i in issues)


def test_preference_violation_is_yellow():
    s = make([(1, "A", False, [0])], [(1, 1, "CS", C.ALL_365)], [(1, 1, 1)]).with_cells([work(1, 2, 1)])   # Mon 2 Nov
    pref = [i for i in validate(s).issues if i.type == "PREFERENCE_VIOLATION"]
    assert pref and pref[0].severity == "YELLOW"


def test_coverage_not_counted_for_worker_on_leave():
    s = sole(C.ALL_365, leave={(1, date(2026, 11, 3)): LeaveType.LEAVE}).with_cells([work(1, 3, 1)])
    assert any(i.type == "COVERAGE_GAP" and i.date.day == 3 for i in validate(s).issues)
