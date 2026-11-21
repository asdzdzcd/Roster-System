import { AlertTriangle } from "lucide-react";
import { Donut, HBar } from "@/components/charts";
import { CHART } from "@/lib/colors";
import type { Cell, Employee, RosterPayload } from "@/api/types";
import { ISSUE_CLS, STATUS } from "@/lib/colors";
import { WD, dayNum, fmtDate, wdOf } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/Avatar";
import { empStats } from "@/lib/stats";
import { ck, type Index } from "./helpers";

export type Open = { keys: string[] } | { edit: { employeeId: number; date: string; el: HTMLElement } };
type OnOpen = (o: Open) => void;

const isWeekend = (d: string) => wdOf(d) >= 5;

function DayHeader({ days, holidays }: { days: string[]; holidays: Record<string, string> }) {
  return (
    <>
      {days.map((d) => (
        <th key={d} title={holidays[d] ? `${fmtDate(d)}: ${holidays[d]}` : fmtDate(d)}
          className={cn("sticky top-0 z-10 min-w-[2.25rem] px-0.5 py-1 text-center text-[11px] font-medium border-b border-slate-200 bg-slate-100", holidays[d] && "bg-purple-100", isWeekend(d) && !holidays[d] && "bg-slate-200")}>
          <div>{dayNum(d)}</div><div className="font-normal text-slate-500">{WD[wdOf(d)][0]}</div>
        </th>
      ))}
    </>
  );
}

export function CellBox({ c, brandCode, gapKeys, issues, onClick, dim }: {
  c?: Cell; brandCode?: string; gapKeys?: string[]; issues?: { severity: "RED" | "ORANGE" | "YELLOW"; reason: string }[]; onClick?: (el: HTMLElement) => void; dim?: boolean;
}) {
  const worst = gapKeys?.length ? "RED" : issues?.find((i) => i.severity === "ORANGE") ? "ORANGE" : issues?.length ? "YELLOW" : null;
  const st = c ? STATUS[c.status] : null;
  const title = [st?.label, ...(issues?.map((i) => i.reason) ?? []), gapKeys?.length ? "Coverage gap. Click for backups" : ""].filter(Boolean).join(" | ");
  return (
    <button type="button" title={title} aria-label={title}
      onClick={(e) => onClick?.(e.currentTarget)}
      className={cn("relative h-7 w-full min-w-[2.25rem] text-[11px] font-medium leading-none border-r border-b border-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500",
        worst ? ISSUE_CLS[worst] : st?.cls ?? "bg-white text-slate-300", dim && "opacity-40")}>
      {st ? (c!.status === "WORK" && brandCode ? brandCode : st.letter) : "·"}
      {worst && <AlertTriangle className="absolute right-0 top-0 h-2.5 w-2.5" aria-hidden />}
      {worst === "RED" && c && c.status !== "WORK" && <span className="sr-only">{st?.label}</span>}
    </button>
  );
}

const code = (name: string) => name.replace(/[^A-Za-z]/g, "").slice(0, 2);

export function EmployeeGrid({ r, idx, employees, groupByPod, onOpen, brandFilter }: {
  r: RosterPayload; idx: Index; employees: Employee[]; groupByPod?: boolean; onOpen: OnOpen; brandFilter?: number;
}) {
  const brandName = new Map(r.brands.map((b) => [b.id, b.name]));
  const podName = new Map(r.pods.map((p) => [p.id, p.name]));
  const rows: (Employee | { pod: number })[] = [];
  if (groupByPod) {
    for (const p of r.pods) {
      rows.push({ pod: p.id });
      rows.push(...employees.filter((e) => e.pod_id === p.id).sort((a, b) => Number(b.is_pod_lead) - Number(a.is_pod_lead) || a.id - b.id));
    }
  } else rows.push(...employees);
  if (!employees.length) return <div className="p-8 text-sm text-slate-500">No employees match these filters.</div>;
  return (
    <div className="overflow-auto max-h-[62vh] rounded-lg border border-slate-200 bg-white">
      <table className="border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-20 min-w-[13rem] bg-slate-100 border-b border-slate-200 px-2 py-1 text-left text-xs font-medium text-slate-600">Employee</th>
            <DayHeader days={r.days} holidays={r.holidays} />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => "pod" in row ? (
            <tr key={`p${row.pod}`}><td colSpan={r.days.length + 1} className="sticky left-0 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-600 border-b border-slate-200">Pod {podName.get(row.pod)}</td></tr>
          ) : (
            <tr key={row.id}>
              <th className="sticky left-0 z-10 bg-white border-b border-slate-100 px-2 text-left text-xs font-medium whitespace-nowrap">
                <div className="flex items-center gap-2 py-0.5">
                  <Avatar id={row.id} name={row.name} size={26} lead={row.is_pod_lead} />
                  <div className="leading-tight"><div>{row.name}</div>
                    <div className="text-[10px] font-normal text-slate-400">{(() => { const s = empStats(r, row); return `${s.work + s.standby}d on · ${s.weeklyOff + s.calendarOff} off${s.leave ? ` · ${s.leave} leave` : ""}`; })()}</div></div>
                </div>
              </th>
              {r.days.map((d) => {
                const k = ck(row.id, d);
                const c = idx.cell.get(k);
                const gapKeys = idx.gapKeysByCell.get(k);
                const dim = brandFilter !== undefined && c?.status === "WORK" && c.brand_id !== brandFilter;
                return (
                  <td key={d} className="p-0">
                    <CellBox c={c} dim={dim} brandCode={c?.brand_id ? code(brandName.get(c.brand_id) ?? "") : undefined}
                      gapKeys={gapKeys} issues={idx.empIssues.get(k)}
                      onClick={(el) => gapKeys?.length ? onOpen({ keys: gapKeys }) : onOpen({ edit: { employeeId: row.id, date: d, el } })} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Brand view: Process x Date matrix of available / required. */
export function BrandMatrix({ r, idx, brandId, onOpen }: { r: RosterPayload; idx: Index; brandId: number; onOpen: OnOpen }) {
  const procs = r.processes.filter((p) => p.brand_id === brandId);
  const m = new Map(r.matrix.map((x) => [`${x.process_id}|${x.date}`, x]));
  const gapKey = new Map(idx.gaps.map((g) => [`${g.process_id}|${g.date}`, g.key]));
  return (
    <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="border-collapse text-sm">
        <thead><tr><th className="sticky left-0 top-0 z-20 min-w-[11rem] bg-slate-100 border-b border-slate-200 px-2 py-1 text-left text-xs font-medium text-slate-600">Process (available / required)</th><DayHeader days={r.days} holidays={r.holidays} /></tr></thead>
        <tbody>
          {procs.map((p) => (
            <tr key={p.id}>
              <th className="sticky left-0 z-10 bg-white border-b border-slate-100 px-2 text-left text-xs font-medium whitespace-nowrap">{p.name}<div className="font-normal text-slate-400">{p.calendar_type.replace(/_/g, " ").toLowerCase()}</div></th>
              {r.days.map((d) => {
                const x = m.get(`${p.id}|${d}`);
                const gk = gapKey.get(`${p.id}|${d}`);
                return (
                  <td key={d} className="p-0">
                    {x ? (
                      <button type="button" disabled={!gk} onClick={() => gk && onOpen({ keys: [gk] })} title={`${x.available} of ${x.required} covered`}
                        className={cn("h-8 w-full min-w-[2.25rem] text-[11px] font-medium border-r border-b border-white/70", gk ? ISSUE_CLS.RED : "bg-green-200 text-green-900")}>
                        {x.available}/{x.required}
                      </button>
                    ) : <div className="h-8 min-w-[2.25rem] bg-slate-100 text-center text-[11px] leading-8 text-slate-400" title="Not operating">–</div>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Employee view: personal month calendar (Mon-Sun weeks). */
export function EmployeeCalendar({ r, idx, employee, onOpen }: { r: RosterPayload; idx: Index; employee: Employee; onOpen: OnOpen }) {
  const lead = (wdOf(r.days[0]));
  const blanks = Array.from({ length: lead });
  const brandName = new Map(r.brands.map((b) => [b.id, b.name]));
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500 mb-1">{WD.map((w) => <div key={w}>{w}</div>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {blanks.map((_, i) => <div key={`b${i}`} />)}
        {r.days.map((d) => {
          const k = ck(employee.id, d);
          const c = idx.cell.get(k);
          const gapKeys = idx.gapKeysByCell.get(k);
          const issues = idx.empIssues.get(k);
          const worst = gapKeys?.length ? "RED" : issues?.find((i) => i.severity === "ORANGE") ? "ORANGE" : issues?.length ? "YELLOW" : null;
          const st = c ? STATUS[c.status] : null;
          return (
            <button key={d} type="button" onClick={(e) => gapKeys?.length ? onOpen({ keys: gapKeys }) : onOpen({ edit: { employeeId: employee.id, date: d, el: e.currentTarget } })}
              className={cn("min-h-[4.5rem] rounded-md p-1.5 text-left text-xs border border-white", worst ? ISSUE_CLS[worst] : st?.cls ?? "bg-slate-50")}>
              <div className="flex justify-between font-semibold"><span>{dayNum(d)}</span>{worst && <AlertTriangle className="h-3 w-3" />}</div>
              <div className="mt-1 font-medium">{st ? `${st.letter} · ${st.label}` : "—"}</div>
              {c?.brand_id && <div className="truncate">{brandName.get(c.brand_id)}</div>}
              {r.holidays[d] && <div className="truncate text-[10px]">{r.holidays[d]}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Employee view header: character, role, stats and a status ring. */
export function EmployeeProfile({ r, employee }: { r: RosterPayload; employee: Employee }) {
  const st = empStats(r, employee);
  const pod = r.pods.find((p) => p.id === employee.pod_id)?.name;
  const procs = r.assignments.filter((a) => a.employee_id === employee.id).length;
  const segs = [
    { label: "Work", value: st.work, color: CHART.work }, { label: "Standby", value: st.standby, color: CHART.standby },
    { label: "Off", value: st.weeklyOff + st.calendarOff, color: CHART.off }, { label: "Leave", value: st.leave, color: CHART.leave }, { label: "Holiday", value: st.holiday, color: CHART.holiday },
  ];
  const tile = (k: string, v: React.ReactNode, sub?: string) => (
    <div className="rounded-lg bg-slate-50 px-3 py-2"><div className="text-[11px] text-slate-500">{k}</div><div className="text-lg font-semibold text-slate-900">{v}</div>{sub && <div className="text-[10px] text-slate-400">{sub}</div>}</div>);
  return (
    <div className="grid gap-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm md:grid-cols-[auto_1fr_auto]">
      <div className="flex items-center gap-3">
        <Avatar id={employee.id} name={employee.name} size={72} lead={employee.is_pod_lead} />
        <div><div className="text-lg font-semibold text-slate-900">{employee.name}</div>
          <div className="text-sm text-slate-500">{employee.is_pod_lead ? "Pod lead · backup pool" : "Agent"} · Pod {pod}</div>
          <div className="text-xs text-slate-400">{procs} processes · prefers off: {employee.preferred_off_weekdays.length ? employee.preferred_off_weekdays.map((d) => WD[d]).join(", ") : "no preference"}</div></div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tile("Work days", st.work)}{tile("Utilisation", `${st.utilisation}%`, "of available days")}
        {tile("Longest streak", `${st.longestStreak}d`, `max ${employee.max_consecutive_work_days ?? 6}`)}{tile("Issues", st.issues + st.prefViolations, `${st.prefViolations} preference`)}
        <div className="col-span-2 sm:col-span-4 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500">Brands worked</div>
          {st.brands.length ? st.brands.map((b) => <HBar key={b.brand_id} label={b.name} value={b.days} max={Math.max(...st.brands.map((x) => x.days))} text={`${b.days}d`} tone="info" />) : <div className="text-xs text-slate-400">No brand days</div>}
        </div>
      </div>
      <div className="flex flex-col items-center gap-2"><Donut segs={segs} size={110} thickness={13} center={st.onDuty} sub="on duty" /></div>
    </div>
  );
}
