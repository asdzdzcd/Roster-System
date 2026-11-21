"""Plain-language reason for an unmet slot. Deterministic code, never the solver."""
from __future__ import annotations

from datetime import date

from .candidates import Candidate, candidates_for_gap
from .types import Snapshot


def _short(c: Candidate) -> str:
    t = c.reason.split(", ", 1)[-1]
    t = t[0].lower() + t[1:]
    t = t.replace("rest rule", "the rest rule")
    return "is " + t if t.startswith(("on ", "already")) else t


def explain_gap(snap: Snapshot, process_id: int, d: date, required: int, available: int) -> str:
    cands = candidates_for_gap(snap, process_id, d)
    if not cands:
        return f"No employee is assigned to {snap.pname(process_id)}"
    head = f"Needs {required}, has {available}. "
    if len(cands) == 1:                                   # sole eligible employee
        c = cands[0]
        if c.code == "ON_LEAVE":
            return head + f"Only eligible employee {c.name} is on approved {c.reason.split('approved ')[-1]}"
        return head + f"Only eligible employee {c.name} {_short(c)}"
    # Dedicated (non-lead) employees first: they are who the slot was planned for. Then the backup pool.
    primary = [c for c in cands if not snap.employees[c.employee_id].is_pod_lead] or cands[:1]
    rest = [c for c in cands if c not in primary]
    parts = ["; ".join(f"{c.name} {_short(c)}" for c in primary) + "."]
    free = [c for c in rest if c.passes]
    if free:
        parts.append(f"Backup available: {free[0].name}.")
    elif rest:
        parts.append("No backup can take it (" + "; ".join(f"{c.name} {_short(c)}" for c in rest) + ").")
    return head + " ".join(parts)
