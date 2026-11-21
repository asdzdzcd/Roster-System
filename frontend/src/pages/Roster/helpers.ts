import type { Cell, Issue, RosterPayload } from "@/api/types";

export interface Index {
  cell: Map<string, Cell>;
  empIssues: Map<string, Issue[]>;      // "emp|date" -> orange / yellow issues
  gapKeysByCell: Map<string, string[]>; // "emp|date" -> coverage-gap keys the cell "owns"
  gaps: Issue[];
}
export const ck = (e: number, d: string) => `${e}|${d}`;

/** Which employee cells represent a coverage gap? The dedicated (non-lead) assignees of that process on that date. */
export function buildIndex(r: RosterPayload): Index {
  const cell = new Map(r.cells.map((c) => [ck(c.employee_id, c.date), c]));
  const empIssues = new Map<string, Issue[]>();
  const gapKeysByCell = new Map<string, string[]>();
  const leads = new Set(r.employees.filter((e) => e.is_pod_lead).map((e) => e.id));
  const gaps = r.issues.filter((i) => i.type === "COVERAGE_GAP");
  for (const i of r.issues) {
    if (i.type !== "COVERAGE_GAP" && i.employee_id) {
      const k = ck(i.employee_id, i.date);
      empIssues.set(k, [...(empIssues.get(k) ?? []), i]);
    }
  }
  for (const g of gaps) {
    const elig = r.assignments.filter((a) => a.process_id === g.process_id).map((a) => a.employee_id);
    const owners = elig.filter((e) => !leads.has(e));
    for (const e of owners.length ? owners : elig) {
      const k = ck(e, g.date);
      gapKeysByCell.set(k, [...(gapKeysByCell.get(k) ?? []), g.key]);
    }
  }
  return { cell, empIssues, gapKeysByCell, gaps };
}
