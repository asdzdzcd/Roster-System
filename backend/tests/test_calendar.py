from datetime import date

from app.core.calendar import closed_status, employee_open, is_operating, required, weeks
from app.core.types import CalType as C
from app.core.types import Status

from .fixtures import SUN8, WED11, make, sole

HOL = {WED11: "Founders Day"}
SUN, WED, MON, THU = date(2026, 11, 8), date(2026, 11, 11), date(2026, 11, 9), date(2026, 11, 12)


def test_three_calendar_types():
    assert is_operating(C.ALL_365, SUN, HOL) and is_operating(C.ALL_365, WED, HOL)          # Sundays + holidays
    assert is_operating(C.ALL_EXCEPT_HOLIDAYS, SUN, HOL) and not is_operating(C.ALL_EXCEPT_HOLIDAYS, WED, HOL)
    assert not is_operating(C.EXCEPT_SUNDAY_AND_HOLIDAYS, SUN, HOL)
    assert not is_operating(C.EXCEPT_SUNDAY_AND_HOLIDAYS, WED, HOL)
    assert is_operating(C.EXCEPT_SUNDAY_AND_HOLIDAYS, MON, HOL)


def test_required_zero_on_closed_day_and_default():
    s = sole(C.EXCEPT_SUNDAY_AND_HOLIDAYS)
    assert required(s, 1, SUN) == 0 and required(s, 1, MON) == 1       # no rule => default 1


def test_requirement_priority_date_over_weekday_over_default():
    s = make([(1, "A", False, [])], [(1, 1, "CS", C.ALL_365)], [(1, 1, 1)],
             reqs=[(1, None, None, 1), (1, 3, None, 2), (1, None, date(2026, 11, 12), 3)])
    assert required(s, 1, date(2026, 11, 5)) == 2      # Thursday rule
    assert required(s, 1, date(2026, 11, 12)) == 3     # date rule beats weekday rule
    assert required(s, 1, date(2026, 11, 6)) == 1      # default


def test_employee_calendar_is_separate_from_brand_calendar():
    s = sole(C.EXCEPT_SUNDAY_AND_HOLIDAYS)
    assert not employee_open(s, 1, SUN8)
    assert closed_status(s, SUN8) == Status.WEEKLY_OFF
    s2 = make([(1, "A", False, [])], [(1, 1, "CS", C.EXCEPT_SUNDAY_AND_HOLIDAYS)], [(1, 1, 1)], holidays={WED11: "H"})
    assert closed_status(s2, WED11) == Status.HOLIDAY


def test_weeks_are_monday_to_sunday():
    w = weeks(sole(C.ALL_365).days)
    assert [len(x) for x in w] == [1, 7, 7, 7, 7, 1]    # 1 Nov is a Sunday, 30 Nov a Monday
