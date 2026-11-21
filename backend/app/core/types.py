"""Plain, frozen data types used by all pure scheduling logic (no DB, no FastAPI)."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from enum import Enum
from functools import cached_property


class CalType(str, Enum):
    ALL_365 = "ALL_365"
    ALL_EXCEPT_HOLIDAYS = "ALL_EXCEPT_HOLIDAYS"
    EXCEPT_SUNDAY_AND_HOLIDAYS = "EXCEPT_SUNDAY_AND_HOLIDAYS"


class Status(str, Enum):
    WORK = "WORK"
    STANDBY = "STANDBY"
    WEEKLY_OFF = "WEEKLY_OFF"
    LEAVE = "LEAVE"
    COMP_OFF = "COMP_OFF"
    HOLIDAY = "HOLIDAY"


class Source(str, Enum):
    SOLVER = "SOLVER"
    MANUAL = "MANUAL"
    REPAIR = "REPAIR"


class LeaveType(str, Enum):
    LEAVE = "LEAVE"
    COMP_OFF = "COMP_OFF"


ON_DUTY = (Status.WORK, Status.STANDBY)


@dataclass(frozen=True)
class Employee:
    id: int
    name: str
    pod_id: int
    is_pod_lead: bool = False
    preferred_off: tuple[int, ...] = ()   # weekdays, 0=Mon .. 6=Sun
    max_consec: int = 6


@dataclass(frozen=True)
class Process:
    id: int
    brand_id: int
    name: str
    cal: CalType


@dataclass(frozen=True)
class Requirement:
    process_id: int
    weekday: int | None
    on_date: date | None
    min_required: int


@dataclass(frozen=True)
class Cell:
    employee_id: int
    date: date
    status: Status
    brand_id: int | None = None
    calendar_off: bool = False
    source: Source = Source.SOLVER


@dataclass(frozen=True)
class Tunables:
    default_min_required: int = 1
    rest_min_week_days: int = 7
    workload_lookback: int = 7


@dataclass(frozen=True)
class Snapshot:
    """Everything needed to judge one month. Built by services from the DB, or by hand in tests."""
    month: str
    days: tuple[date, ...]
    employees: dict[int, Employee]
    brands: dict[int, str]
    pods: dict[int, str]
    processes: dict[int, Process]
    assignments: frozenset[tuple[int, int, int]]          # (employee_id, brand_id, process_id)
    holidays: dict[date, str]
    requirements: tuple[Requirement, ...]
    leaves: dict[tuple[int, date], LeaveType]
    cells: tuple[Cell, ...] = ()
    tun: Tunables = field(default_factory=Tunables)

    def with_cells(self, cells) -> "Snapshot":
        return Snapshot(self.month, self.days, self.employees, self.brands, self.pods, self.processes,
                        self.assignments, self.holidays, self.requirements, self.leaves, tuple(cells), self.tun)

    @cached_property
    def procs_of(self) -> dict[tuple[int, int], list[int]]:
        """(employee, brand) -> process ids the employee holds."""
        out: dict[tuple[int, int], list[int]] = {}
        for e, b, p in sorted(self.assignments):
            out.setdefault((e, b), []).append(p)
        return out

    @cached_property
    def eligible(self) -> dict[int, list[int]]:
        """process -> employee ids with an Assignment for it."""
        out: dict[int, list[int]] = {}
        for e, _b, p in sorted(self.assignments):
            out.setdefault(p, []).append(e)
        return out

    @cached_property
    def cell_index(self) -> dict[tuple[int, date], list[Cell]]:
        out: dict[tuple[int, date], list[Cell]] = {}
        for c in self.cells:
            out.setdefault((c.employee_id, c.date), []).append(c)
        return out

    def cell(self, e: int, d: date) -> Cell | None:
        lst = self.cell_index.get((e, d))
        return lst[0] if lst else None

    def pname(self, p: int) -> str:
        return self.processes[p].name

    def bname(self, b: int) -> str:
        return self.brands[b]
