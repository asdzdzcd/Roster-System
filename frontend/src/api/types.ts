export type Status = "WORK" | "STANDBY" | "WEEKLY_OFF" | "LEAVE" | "COMP_OFF" | "HOLIDAY";
export type Severity = "RED" | "ORANGE" | "YELLOW";
export type CalType = "ALL_365" | "ALL_EXCEPT_HOLIDAYS" | "EXCEPT_SUNDAY_AND_HOLIDAYS";

export interface Employee { id: number; name: string; pod_id: number; is_pod_lead: boolean; preferred_off_weekdays: number[]; max_consecutive_work_days?: number }
export interface Brand { id: number; name: string }
export interface Pod { id: number; name: string; lead_employee_id?: number | null }
export interface Process { id: number; brand_id: number; name: string; calendar_type: CalType }
export interface Assignment { id?: number; employee_id: number; brand_id: number; process_id: number }
export interface Requirement { id: number; process_id: number; weekday: number | null; on_date: string | null; min_required: number }
export interface Holiday { id: number; date: string; name: string }
export interface Cell { employee_id: number; date: string; status: Status; brand_id: number | null; calendar_off: boolean; source: string }

export interface Issue {
  key: string; type: string; severity: Severity; date: string;
  brand_id: number | null; brand: string | null; process_id: number | null; process: string | null;
  employee_id: number | null; employee: string | null; required: number | null; available: number | null;
  reason: string; passing_backups?: number; resolution?: string;
}
export interface Kpis {
  coverage_pct: number; employees_scheduled: number; employees_total: number; coverage_gaps: number;
  employees_on_leave: number; pending_decisions: number; resource_conflicts: number; preference_violations: number;
}
export interface RosterPayload {
  month: string; days: string[]; holidays: Record<string, string>;
  pods: Pod[]; brands: Brand[]; processes: Process[]; employees: Employee[];
  assignments: { employee_id: number; brand_id: number; process_id: number }[];
  leaves: { employee_id: number; date: string; type: string }[];
  roster: { id: number; month: string; status: "DRAFT" | "VALIDATED" | "PUBLISHED"; last_solve: Record<string, unknown> | null } | null;
  cells: Cell[]; issues: Issue[]; kpis: Kpis | null;
  coverage: { total: Cov; by_brand: Record<string, Cov>; by_process: Record<string, Cov> } | null;
  matrix: { process_id: number; brand_id: number; date: string; required: number; available: number }[];
}
export interface Cov { required: number; covered: number; pct: number }
export interface Dashboard {
  month: string; employees: number; brands: number; pods: number; processes: number; employees_on_leave: number;
  roster_status: "NONE" | "DRAFT" | "VALIDATED" | "PUBLISHED"; roster_id: number | null;
  coverage_pct: number | null; unresolved_conflicts: number | null; conflicts: { red: number; orange: number; yellow: number } | null;
}
export interface Preview { coverage_before: number; coverage_after: number; added: Issue[]; removed: Issue[] }
export interface Candidate { employee_id: number; name: string; pod: string; passes: boolean; code: string; reason: string; standby: boolean; preview: Preview | null }
export interface Swap { employee_id: number; name: string; work_on: string; off_on: string; reason: string; preview: Preview }
export interface Alternatives { gap: Issue; state: "REASSIGN" | "SWAP" | "UNRESOLVABLE" | "MANUAL"; candidates: Candidate[]; swaps: Swap[]; message: string }
export interface GenerateResult {
  result: "FEASIBLE" | "CONFLICTS_FOUND" | "INFEASIBLE"; message: string; roster_id: number | null;
  gaps?: number; resource_conflicts?: number; preference_violations?: number; coverage_pct?: number; seconds?: number;
}
export interface LeaveImpact {
  roster_exists: boolean; coverage_before: number | null; coverage_after: number | null; new_gaps: Issue[];
  other_dates: string[]; affected_brands: string[];
}
export interface CellEditPreview extends Preview { blocked: boolean; block_reason: string | null; requires_confirm: boolean; applied: boolean }
