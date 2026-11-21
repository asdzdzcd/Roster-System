import type { Status } from "@/api/types";

// Colour is never the only signal: every status also has a letter.
export const STATUS: Record<Status, { label: string; letter: string; cls: string }> = {
  WORK: { label: "Work", letter: "W", cls: "bg-emerald-200 text-emerald-900" },
  STANDBY: { label: "Standby", letter: "S", cls: "bg-lime-100 text-lime-800" },
  WEEKLY_OFF: { label: "Weekly off", letter: "O", cls: "bg-slate-100 text-slate-500" },
  LEAVE: { label: "Leave", letter: "L", cls: "bg-sky-200 text-sky-900" },
  COMP_OFF: { label: "Comp-off", letter: "C", cls: "bg-cyan-200 text-cyan-900" },
  HOLIDAY: { label: "Holiday", letter: "H", cls: "bg-violet-200 text-violet-900" },
};
export const ISSUE_CLS = {
  RED: "bg-rose-500 text-white", ORANGE: "bg-orange-400 text-orange-950", YELLOW: "bg-amber-200 text-amber-900",
} as const;
export const SEV_LABEL = { RED: "Critical", ORANGE: "Resource conflict", YELLOW: "Preference" } as const;
export const TYPE_LABEL: Record<string, string> = {
  COVERAGE_GAP: "Coverage gap", WORKING_ON_LEAVE: "Working on leave", INELIGIBLE_ASSIGNMENT: "Ineligible assignment",
  DOUBLE_BOOKING: "Double booking", WORKING_ON_CLOSED_DAY: "Working on closed day", REST_VIOLATION: "Rest rule violated",
  PREFERENCE_VIOLATION: "Preference violation",
};

export const CHART = { work: "#10b981", standby: "#a3e635", off: "#cbd5e1", leave: "#38bdf8", holiday: "#a78bfa", accent: "#4f46e5" };
