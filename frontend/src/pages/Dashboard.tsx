import { AlertTriangle, CalendarOff, CalendarCheck2, Layers, RotateCcw, ShieldCheck, Users, Workflow } from "lucide-react";
import { useState } from "react";
import { useDashboard, useReset, useRoster } from "@/api/hooks";
import { Avatar } from "@/components/Avatar";
import { Donut, DayBars, HBar, Legend, StackBar, type Seg } from "@/components/charts";
import { Badge, Button, Card, Empty, ErrorState, KpiCard, Spinner } from "@/components/ui";
import { CHART, ISSUE_CLS, SEV_LABEL, TYPE_LABEL } from "@/lib/colors";
import { fmtDate, fmtMonth } from "@/lib/dates";
import { dayCoverage, empStats, statusTotals } from "@/lib/stats";

const STATUS_CLS = { NONE: "bg-slate-100 text-slate-600", DRAFT: "bg-slate-200 text-slate-700", VALIDATED: "bg-sky-100 text-sky-800", PUBLISHED: "bg-emerald-100 text-emerald-800" } as const;

export default function Dashboard({ month, goto }: { month: string; goto: (p: string) => void }) {
  const q = useDashboard(month);
  const roster = useRoster(month);
  const reset = useReset();
  const [confirm, setConfirm] = useState(false);
  if (q.isLoading) return <Spinner />;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data, r = roster.data;
  const bad = (d.unresolved_conflicts ?? 0) > 0;
  const has = !!(r && r.roster && r.coverage);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">{fmtMonth(month)}: coverage, workload and what needs your attention</p>
        </div>
        <Badge className={STATUS_CLS[d.roster_status]}>{d.roster_status === "NONE" ? "No roster" : d.roster_status}</Badge>
        <div className="ml-auto">
          {confirm ? (
            <span className="flex items-center gap-2 text-sm">Reset all data to the sample set? <Button variant="danger" onClick={async () => { await reset.mutateAsync(undefined); setConfirm(false); }}>Reset</Button><Button onClick={() => setConfirm(false)}>Cancel</Button></span>
          ) : <Button onClick={() => setConfirm(true)}><RotateCcw className="h-4 w-4" />Reset sample data</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        <KpiCard icon={<Users className="h-5 w-5" />} label="Employees" value={d.employees} />
        <KpiCard icon={<Layers className="h-5 w-5" />} label="Brands" value={d.brands} sub={`${d.processes} processes`} />
        <KpiCard icon={<Workflow className="h-5 w-5" />} label="Pods" value={d.pods} />
        <KpiCard icon={<CalendarOff className="h-5 w-5" />} label="On leave" value={d.employees_on_leave} sub="this month" />
        <KpiCard icon={<ShieldCheck className="h-5 w-5" />} label="Coverage" value={d.coverage_pct === null ? "–" : `${d.coverage_pct}%`} tone={d.coverage_pct === null ? undefined : d.coverage_pct === 100 ? "ok" : "bad"} />
        <KpiCard icon={<AlertTriangle className="h-5 w-5" />} label="Unresolved" value={d.unresolved_conflicts ?? "–"} tone={d.unresolved_conflicts === null ? undefined : bad ? "bad" : "ok"}
          sub={d.conflicts ? `${d.conflicts.red} critical · ${d.conflicts.orange} resource` : undefined} />
        <KpiCard icon={<CalendarCheck2 className="h-5 w-5" />} label="Roster" value={d.roster_status === "NONE" ? "None" : d.roster_status[0] + d.roster_status.slice(1).toLowerCase()} />
      </div>

      {!has || !r ? (
        <Card><Empty title="No roster yet" hint="Generate a roster to see coverage, workload and attention items here."
          action={<Button variant="primary" onClick={() => goto("generate")}>Generate Roster</Button>} /></Card>
      ) : <Insights r={r} goto={goto} />}
    </div>
  );
}

function Insights({ r, goto }: { r: NonNullable<ReturnType<typeof useRoster>["data"]>; goto: (p: string) => void }) {
  const cov = r.coverage!;
  const totals = statusTotals(r);
  const statusSegs: Seg[] = [
    { label: "Work", value: totals.WORK, color: CHART.work }, { label: "Standby", value: totals.STANDBY, color: CHART.standby },
    { label: "Off", value: totals.WEEKLY_OFF, color: CHART.off }, { label: "Leave", value: totals.LEAVE, color: CHART.leave }, { label: "Holiday", value: totals.HOLIDAY, color: CHART.holiday },
  ];
  const covSegs: Seg[] = [
    { label: "Covered", value: cov.total.covered, color: CHART.work }, { label: "Gap", value: cov.total.required - cov.total.covered, color: "#f43f5e" },
  ];
  const brandRows = r.brands.map((b) => ({ b, c: cov.by_brand[String(b.id)] })).filter((x) => x.c).sort((a, b) => a.c.pct - b.c.pct || a.b.name.localeCompare(b.b.name)).slice(0, 8);
  const podRows = r.pods.map((p) => {
    const es = r.employees.filter((e) => e.pod_id === p.id).map((e) => empStats(r, e));
    const sum = (k: "work" | "standby" | "weeklyOff" | "leave") => es.reduce((a, x) => a + x[k], 0);
    return { p, n: es.length, work: sum("work"), standby: sum("standby"), off: sum("weeklyOff"), leave: sum("leave") };
  });
  const ranked = r.employees.map((e) => ({ e, s: empStats(r, e) })).sort((a, b) => b.s.work - a.s.work || a.e.id - b.e.id);
  const backups = r.employees.filter((e) => e.is_pod_lead).map((e) => ({ e, s: empStats(r, e) }));
  const attention = r.issues.filter((i) => i.severity !== "YELLOW").slice(0, 6);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold text-slate-800">Required coverage</div>
          <div className="flex items-center gap-4">
            <Donut segs={covSegs} center={`${cov.total.pct}%`} sub="covered" />
            <div className="space-y-1 text-xs text-slate-600">
              <div><b className="text-lg text-slate-900">{cov.total.covered}</b> of {cov.total.required} required slots</div>
              <Legend segs={covSegs} />
            </div>
          </div>
        </Card>
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><div className="text-sm font-semibold text-slate-800">Coverage by day</div>
            <div className="flex gap-3 text-[11px] text-slate-500"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-400" />100%</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-rose-500" />gap</span></div></div>
          <DayBars days={r.days} pct={dayCoverage(r)} holidays={r.holidays} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 space-y-3">
          <div className="text-sm font-semibold text-slate-800">Status mix (all employee-days)</div>
          <StackBar segs={statusSegs} height={16} /><Legend segs={statusSegs} />
          <div className="pt-2 text-sm font-semibold text-slate-800">By pod</div>
          <div className="space-y-2.5">
            {podRows.map((x) => (
              <div key={x.p.id}><div className="mb-1 flex justify-between text-xs text-slate-600"><span className="font-medium text-slate-800">{x.p.name}</span><span>{x.n} people</span></div>
                <StackBar segs={[{ label: "Work", value: x.work, color: CHART.work }, { label: "Standby", value: x.standby, color: CHART.standby }, { label: "Off", value: x.off, color: CHART.off }, { label: "Leave", value: x.leave, color: CHART.leave }]} /></div>))}
          </div>
        </Card>

        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between text-sm font-semibold text-slate-800">Brand coverage <span className="text-xs font-normal text-slate-500">lowest first</span></div>
          {brandRows.map(({ b, c }) => <HBar key={b.id} label={b.name} value={c.pct} />)}
        </Card>

        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-800">Needs attention
            <button className="text-xs font-normal text-indigo-600 hover:underline" onClick={() => goto("conflicts")}>Open Conflict Centre</button></div>
          {attention.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-8 text-center text-sm text-emerald-700"><ShieldCheck className="h-8 w-8" />All required coverage is met.<span className="text-xs text-slate-500">No resource conflicts.</span></div>
          ) : (
            <ul className="space-y-2">{attention.map((i) => (
              <li key={i.key} className="rounded-lg border border-slate-100 p-2 text-xs">
                <div className="flex items-center gap-2"><Badge className={ISSUE_CLS[i.severity]}>{SEV_LABEL[i.severity]}</Badge><span className="font-medium text-slate-800">{TYPE_LABEL[i.type]}</span><span className="ml-auto text-slate-500">{fmtDate(i.date)}</span></div>
                <div className="mt-1 text-slate-600">{i.brand ? `${i.brand}${i.process ? " / " + i.process : ""}: ` : ""}{i.reason}</div>
              </li>))}</ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold text-slate-800">Busiest people <span className="text-xs font-normal text-slate-500">work days this month</span></div>
          <div className="space-y-2">{ranked.slice(0, 6).map(({ e, s }) => (
            <HBar key={e.id} left={<Avatar id={e.id} name={e.name} size={24} lead={e.is_pod_lead} />} label={e.name} value={s.work} max={Math.max(1, r.days.length)} text={`${s.work}d`} tone="info" />))}</div>
        </Card>
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold text-slate-800">Backup pool <span className="text-xs font-normal text-slate-500">pod leads: days spent covering other brands</span></div>
          <div className="space-y-2">{backups.map(({ e, s }) => (
            <HBar key={e.id} left={<Avatar id={e.id} name={e.name} size={24} lead />} label={e.name} value={s.work} max={Math.max(1, s.onDuty)} text={`${s.work}d`} tone="info" />))}</div>
          <p className="mt-3 text-xs text-slate-500">Standby days are on-call days with no brand assigned. Balanced backup workload keeps any one lead from burning out.</p>
        </Card>
      </div>
    </>
  );
}
