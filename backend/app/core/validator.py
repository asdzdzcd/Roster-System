"""Pure validator: Snapshot in, issues + coverage out. No solver code, no DB."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from .calendar import operating_for, required
from .explain import explain_gap
from .rules import duty_map, rest_problems
from .types import ON_DUTY, Snapshot, Status

RED, ORANGE, YELLOW = "RED", "ORANGE", "YELLOW"
SEV_ORDER = {RED: 0, ORANGE: 1, YELLOW: 2}


@dataclass(frozen=True)
class Issue:
    type: str
    severity: str
    date: date
    brand_id: int | None
    process_id: int | None
    employee_id: int | None
    required: int | None
    available: int | None
    reason: str

    @property
    def key(self) -> str:
        return f"{self.type}:{self.date.isoformat()}:{self.brand_id or '-'}:{self.process_id or '-'}:{self.employee_id or '-'}"


@dataclass
class Cov:
    required: int = 0
    covered: int = 0

    @property
    def pct(self) -> float:
        return 100.0 if self.required == 0 else round(100.0 * self.covered / self.required, 1)


@dataclass
class ValidationResult:
    issues: list[Issue]
    total: Cov = field(default_factory=Cov)
    by_brand: dict[int, Cov] = field(default_factory=dict)
    by_process: dict[int, Cov] = field(default_factory=dict)

    @property
    def keys(self) -> set[str]:
        return {i.key for i in self.issues}

    def count(self, severity: str) -> int:
        return sum(1 for i in self.issues if i.severity == severity)


def validate(snap: Snapshot) -> ValidationResult:
    issues: list[Issue] = []
    res = ValidationResult(issues)

    # --- Coverage: required vs scheduled per (brand, process, date) ---------------------------------
    # Why: coverage is the core business requirement; a WORK cell on leave or without eligibility doesn't count.
    for pid, proc in sorted(snap.processes.items()):
        for d in snap.days:
            req = required(snap, pid, d)
            if req == 0:
                continue
            covered = 0
            for e in snap.eligible.get(pid, []):
                if (e, d) in snap.leaves:
                    continue
                c = snap.cell(e, d)
                if c and c.status == Status.WORK and c.brand_id == proc.brand_id:
                    covered += 1
            got = min(covered, req)
            for cov in (res.total, res.by_brand.setdefault(proc.brand_id, Cov()), res.by_process.setdefault(pid, Cov())):
                cov.required += req
                cov.covered += got
            if covered < req:
                issues.append(Issue("COVERAGE_GAP", RED, d, proc.brand_id, pid, None, req, covered,
                                    explain_gap(snap, pid, d, req, covered)))

    # --- Per-cell resource checks ---------------------------------------------------------------------
    for (e, d), cells in sorted(snap.cell_index.items()):
        emp = snap.employees[e]
        # Why: one person cannot serve two brands on one date (spec rule 7).
        duty_cells = [c for c in cells if c.status in ON_DUTY]
        if len(duty_cells) > 1:
            issues.append(Issue("DOUBLE_BOOKING", ORANGE, d, duty_cells[0].brand_id, None, e, 1, len(duty_cells),
                                f"{emp.name} is booked {len(duty_cells)} times on {d:%d %b}"))
        for c in cells:
            if c.status not in ON_DUTY:
                continue
            # Why: approved leave must always be respected.
            if (e, d) in snap.leaves:
                issues.append(Issue("WORKING_ON_LEAVE", ORANGE, d, c.brand_id, None, e, None, None,
                                    f"{emp.name} is scheduled but on approved leave/comp-off"))
            if c.status == Status.WORK:
                if c.brand_id is None or (e, c.brand_id) not in snap.procs_of:
                    bn = snap.bname(c.brand_id) if c.brand_id in snap.brands else "no brand"
                    issues.append(Issue("INELIGIBLE_ASSIGNMENT", ORANGE, d, c.brand_id, None, e, None, None,
                                        f"{emp.name} has no assignment for {bn}"))
                # Why: a brand closed that day needs no work; working it is a rostering error.
                elif not operating_for(snap, e, c.brand_id, d):
                    issues.append(Issue("WORKING_ON_CLOSED_DAY", ORANGE, d, c.brand_id, None, e, None, None,
                                        f"{snap.bname(c.brand_id)} is closed on {d:%d %b} for {emp.name}'s processes"))
            # Preference (soft): on duty on a preferred weekly-off weekday.
            if d.weekday() in emp.preferred_off:
                issues.append(Issue("PREFERENCE_VIOLATION", YELLOW, d, c.brand_id, None, e, None, None,
                                    f"{emp.name} prefers {d:%A} off but is on duty"))

    # --- Rest rule per employee ---------------------------------------------------------------------
    for e in sorted(snap.employees):
        for d, why in rest_problems(snap, e, duty_map(snap, e)):
            issues.append(Issue("REST_VIOLATION", ORANGE, d, None, None, e, None, None,
                                f"{snap.employees[e].name}: {why}"))

    issues.sort(key=lambda i: (SEV_ORDER[i.severity], i.date, i.brand_id or 0, i.process_id or 0, i.employee_id or 0, i.type))
    return res


@dataclass
class Diff:
    coverage_before: float
    coverage_after: float
    added: list[Issue]
    removed: list[Issue]

    @property
    def new_blocking(self) -> list[Issue]:
        return [i for i in self.added if i.severity in (RED, ORANGE)]


def diff(before: ValidationResult, after: ValidationResult) -> Diff:
    bk, ak = before.keys, after.keys
    return Diff(before.total.pct, after.total.pct,
                [i for i in after.issues if i.key not in bk],
                [i for i in before.issues if i.key not in ak])
