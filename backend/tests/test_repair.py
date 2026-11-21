"""Weekly-off swap at core level."""
from datetime import date

from app.core import candidates as cand
from app.core.repair import propose_swaps
from app.core.types import CalType as C
from app.core.types import Cell, LeaveType, Source, Status
from app.core.validator import validate

from .fixtures import make, work


def test_swap_when_backup_would_break_rest_rule():
    leave = {(1, date(2026, 11, 20)): LeaveType.LEAVE}
    snap = make([(1, "Asha", False, []), (2, "Bela", True, [])], [(1, 1, "CS", C.ALL_365)], [(1, 1, 1), (2, 1, 1)], leaves=leave)
    cells = [Cell(1, date(2026, 11, 20), Status.LEAVE)]
    cells += [work(1, d, 1) for d in range(16, 23) if d != 20]
    # Bela: weekly off on the 20th, standing by every other day of that week
    cells += [Cell(2, date(2026, 11, 20), Status.WEEKLY_OFF, None, False, Source.SOLVER)]
    cells += [Cell(2, date(2026, 11, d), Status.STANDBY) for d in range(16, 23) if d != 20]
    snap = snap.with_cells(cells)
    gap_day = date(2026, 11, 20)
    c = cand.candidates_for_gap(snap, 1, gap_day)
    bela = next(x for x in c if x.name == "Bela")
    assert not bela.passes and bela.code == "REST_RULE"                  # direct reassign fails ...
    swaps = propose_swaps(snap, 1, gap_day)                              # ... the weekly-off swap works
    assert swaps and swaps[0].employee_name == "Bela" and swaps[0].work_on == gap_day
    sw = swaps[0]
    new = snap.with_cells([x for x in snap.cells if not (x.employee_id == 2 and x.date in (sw.work_on, sw.off_on))] + sw.cells)
    assert not [i for i in validate(new).issues if i.type == "COVERAGE_GAP" and i.date == gap_day]


def test_calendar_off_days_never_swap():
    snap = make([(1, "Asha", False, []), (2, "Bela", True, [])], [(1, 1, "CS", C.ALL_365)], [(1, 1, 1), (2, 1, 1)])
    d = date(2026, 11, 20)
    snap = snap.with_cells([Cell(2, d, Status.WEEKLY_OFF, None, True, Source.SOLVER), Cell(2, date(2026, 11, 19), Status.STANDBY)])
    assert propose_swaps(snap, 1, d) == []
