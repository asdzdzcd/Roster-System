import type { Employee, RosterPayload } from "@/api/types";

export interface EmpStats {
  work: number; standby: number; weeklyOff: number; calendarOff: number; leave: number; holiday: number;
  onDuty: number; available: number; utilisation: number; longestStreak: number; prefViolations: number; issues: number;
  brands: { brand_id: number; name: string; days: number }[];
}

export function empStats(r: RosterPayload, e: Employee): EmpStats {
  const cells = r.cells.filter((c) => c.employee_id === e.id).sort((a, b) => a.date.localeCompare(b.date));
  const bn = new Map(r.brands.map((b) => [b.id, b.name]));
  const by = new Map<number, number>();
  let work = 0, standby = 0, weeklyOff = 0, calendarOff = 0, leave = 0, holiday = 0, streak = 0, longest = 0;
  for (const c of cells) {
    const duty = c.status === "WORK" || c.status === "STANDBY";
    streak = duty ? streak + 1 : 0; longest = Math.max(longest, streak);
    if (c.status === "WORK") { work++; if (c.brand_id) by.set(c.brand_id, (by.get(c.brand_id) ?? 0) + 1); }
    else if (c.status === "STANDBY") standby++;
    else if (c.status === "LEAVE" || c.status === "COMP_OFF") leave++;
    else if (c.status === "HOLIDAY") holiday++;
    else if (c.calendar_off) calendarOff++;
    else weeklyOff++;
  }
  const available = cells.length - leave - holiday - calendarOff;
  const mine = r.issues.filter((i) => i.employee_id === e.id);
  return {
    work, standby, weeklyOff, calendarOff, leave, holiday, onDuty: work + standby, available,
    utilisation: available ? Math.round(((work + standby) / available) * 100) : 0, longestStreak: longest,
    prefViolations: mine.filter((i) => i.type === "PREFERENCE_VIOLATION").length, issues: mine.filter((i) => i.severity !== "YELLOW").length,
    brands: [...by].map(([brand_id, days]) => ({ brand_id, name: bn.get(brand_id) ?? "", days })).sort((a, b) => b.days - a.days),
  };
}

export function statusTotals(r: RosterPayload) {
  const t = { WORK: 0, STANDBY: 0, WEEKLY_OFF: 0, LEAVE: 0, HOLIDAY: 0 };
  for (const c of r.cells) {
    if (c.status === "WORK") t.WORK++; else if (c.status === "STANDBY") t.STANDBY++;
    else if (c.status === "LEAVE" || c.status === "COMP_OFF") t.LEAVE++; else if (c.status === "HOLIDAY") t.HOLIDAY++; else t.WEEKLY_OFF++;
  }
  return t;
}

/** Coverage % per day from the process x date matrix (null = nothing required that day). */
export function dayCoverage(r: RosterPayload): (number | null)[] {
  return r.days.map((d) => {
    let req = 0, got = 0;
    for (const m of r.matrix) if (m.date === d) { req += m.required; got += Math.min(m.available, m.required); }
    return req ? Math.round((got / req) * 1000) / 10 : null;
  });
}
