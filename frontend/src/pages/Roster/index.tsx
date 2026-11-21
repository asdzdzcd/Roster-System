import { AlertTriangle, CalendarOff, CalendarPlus, CheckCircle2, Lightbulb, Rocket, ShieldCheck, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { usePublish, useRoster, useValidate } from "@/api/hooks";
import { AddLeaveDialog } from "@/components/AddLeaveDialog";
import { CellPopover } from "@/components/CellPopover";
import { ConflictDrawer } from "@/components/ConflictDrawer";
import { Badge, Button, Card, Empty, ErrorState, KpiCard, Select, Spinner } from "@/components/ui";
import { ISSUE_CLS, STATUS } from "@/lib/colors";
import { fmtMonth } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { BrandMatrix, EmployeeCalendar, EmployeeGrid, EmployeeProfile, type Open } from "./Grids";
import { buildIndex } from "./helpers";

const VIEWS = ["Company", "Pod", "Brand", "Process", "Employee"] as const;
type View = (typeof VIEWS)[number];
const STATUS_CLS = { DRAFT: "bg-slate-200 text-slate-700", VALIDATED: "bg-sky-100 text-sky-800", PUBLISHED: "bg-emerald-100 text-emerald-800" } as const;

export default function RosterPage({ month, goto, openKeys, clearOpenKeys }: { month: string; goto: (p: string) => void; openKeys?: string[] | null; clearOpenKeys?: () => void }) {
  const q = useRoster(month);
  const validate = useValidate(), publish = usePublish();
  const [view, setView] = useState<View>("Company");
  const [f, setF] = useState({ pod: 0, brand: 0, process: 0, employee: 0 });
  const [open, setOpen] = useState<Open | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const r = q.data;
  const idx = useMemo(() => (r ? buildIndex(r) : null), [r]);

  if (q.isLoading) return <Spinner label="Loading roster…" />;
  if (q.error || !r || !idx) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!r.roster || !r.kpis) {
    return <Empty title={`No roster for ${fmtMonth(month)} yet`} hint="Generate one to see coverage, conflicts and schedules."
      action={<Button variant="primary" onClick={() => goto("generate")}>Go to Generate Roster</Button>} />;
  }
  const rid = r.roster.id, k = r.kpis;
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  // --- filtering -------------------------------------------------------------------------------------
  const procsOfBrand = f.brand ? r.processes.filter((p) => p.brand_id === f.brand) : r.processes;
  const brandId = f.brand || (view === "Process" && f.process ? r.processes.find((p) => p.id === f.process)?.brand_id : 0) || r.brands[0].id;
  const procId = f.process || r.processes.find((p) => p.brand_id === brandId)?.id || 0;
  const employees = r.employees.filter((e) =>
    (!f.pod || e.pod_id === f.pod) && (!f.employee || e.id === f.employee) &&
    (!f.brand || r.assignments.some((a) => a.employee_id === e.id && a.brand_id === f.brand)) &&
    (!f.process || r.assignments.some((a) => a.employee_id === e.id && a.process_id === f.process)));
  const empForView = r.employees.find((e) => e.id === (f.employee || employees[0]?.id)) ?? r.employees[0];
  const brandEmployees = r.employees.filter((e) => r.assignments.some((a) => a.employee_id === e.id && a.brand_id === brandId));
  const procEmployees = r.employees.filter((e) => r.assignments.some((a) => a.employee_id === e.id && a.process_id === procId));

  const run = async (fn: () => Promise<{ ok?: boolean; message?: string }>) => {
    try { const x = await fn(); setMsg({ ok: x.ok !== false, text: x.message ?? "Done" }); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };

  const drawerKeys = open && "keys" in open ? open.keys : openKeys ?? null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div><h1 className="text-xl font-semibold text-slate-900">Roster</h1><p className="text-sm text-slate-500">{fmtMonth(month)}: click a red cell for backups, any other cell to edit</p></div>
        <Badge className={STATUS_CLS[r.roster.status]}>{r.roster.status}</Badge>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button onClick={() => setLeaveOpen(true)}><CalendarPlus className="h-4 w-4" />Add leave</Button>
          <Button onClick={() => run(() => validate.mutateAsync(rid))} disabled={validate.isPending}><CheckCircle2 className="h-4 w-4" />Validate</Button>
          <Button variant="primary" onClick={() => run(async () => { const x = await publish.mutateAsync(rid); return { message: `Roster ${x.status.toLowerCase()}.` }; })} disabled={publish.isPending}><Rocket className="h-4 w-4" />Publish</Button>
        </div>
      </div>
      {msg && <div role="status" className={cn("rounded-md border p-2.5 text-sm", msg.ok ? "bg-green-50 border-green-200 text-green-800" : "bg-red-50 border-red-200 text-red-800")}>{msg.text}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <KpiCard icon={<ShieldCheck className="h-5 w-5" />} label="Coverage" value={`${k.coverage_pct}%`} tone={k.coverage_pct === 100 ? "ok" : "bad"} />
        <KpiCard icon={<Users className="h-5 w-5" />} label="Employees scheduled" value={`${k.employees_scheduled}/${k.employees_total}`} />
        <KpiCard icon={<AlertTriangle className="h-5 w-5" />} label="Coverage gaps" value={k.coverage_gaps} tone={k.coverage_gaps ? "bad" : "ok"} sub={k.resource_conflicts ? `${k.resource_conflicts} resource conflict(s)` : undefined} />
        <KpiCard icon={<CalendarOff className="h-5 w-5" />} label="Employees on leave" value={k.employees_on_leave} />
        <KpiCard icon={<Lightbulb className="h-5 w-5" />} label="Pending decisions" value={k.pending_decisions} sub="Gaps with a suggested fix" />
      </div>

      <Card className="p-3 flex flex-wrap items-end gap-2">
        <Sel label="Pod" v={f.pod} on={(v) => set({ pod: v })} opts={r.pods} />
        <Sel label="Brand" v={f.brand} on={(v) => set({ brand: v, process: 0 })} opts={r.brands} />
        <Sel label="Process" v={f.process} on={(v) => set({ process: v })} opts={procsOfBrand.map((p) => ({ id: p.id, name: f.brand ? p.name : `${r.brands.find((b) => b.id === p.brand_id)?.name} / ${p.name}` }))} />
        <Sel label="Employee" v={f.employee} on={(v) => set({ employee: v })} opts={r.employees} />
        <div className="ml-auto flex rounded-md border border-slate-300 overflow-hidden" role="tablist" aria-label="View">
          {VIEWS.map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn("px-3 py-1.5 text-sm", view === v ? "bg-indigo-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50")}>{v}</button>)}
        </div>
      </Card>

      <Legend />

      {view === "Company" && <EmployeeGrid r={r} idx={idx} employees={employees} onOpen={setOpen} />}
      {view === "Pod" && <EmployeeGrid r={r} idx={idx} employees={employees} groupByPod onOpen={setOpen} />}
      {view === "Brand" && (<div className="space-y-3">
        <div className="text-sm text-slate-600">Brand: <b>{r.brands.find((b) => b.id === brandId)?.name}</b>{!f.brand && " (pick another in the Brand filter)"}</div>
        <BrandMatrix r={r} idx={idx} brandId={brandId} onOpen={setOpen} />
        <EmployeeGrid r={r} idx={idx} employees={brandEmployees} onOpen={setOpen} brandFilter={brandId} />
      </div>)}
      {view === "Process" && (<div className="space-y-3">
        <div className="text-sm text-slate-600">Process: <b>{r.brands.find((b) => b.id === brandId)?.name} / {r.processes.find((p) => p.id === procId)?.name}</b>. Who covers it each day.</div>
        <EmployeeGrid r={r} idx={idx} employees={procEmployees} onOpen={setOpen} brandFilter={brandId} />
      </div>)}
      {view === "Employee" && empForView && (<div className="space-y-2">
        <div className="text-xs text-slate-500">Use the Employee filter above to switch person.</div>
        <EmployeeProfile r={r} employee={empForView} />
        <EmployeeCalendar r={r} idx={idx} employee={empForView} onOpen={setOpen} />
      </div>)}

      {drawerKeys && <ConflictDrawer keys={drawerKeys} rosterId={rid} onClose={() => { setOpen(null); clearOpenKeys?.(); }} />}
      {open && "edit" in open && <CellPopover r={r} employeeId={open.edit.employeeId} date={open.edit.date} anchor={open.edit.el} onClose={() => setOpen(null)} />}
      {leaveOpen && <AddLeaveDialog r={r} onClose={() => setLeaveOpen(false)} onReview={(keys) => setOpen({ keys })} />}
    </div>
  );
}

function Sel({ label, v, on, opts }: { label: string; v: number; on: (v: number) => void; opts: { id: number; name: string }[] }) {
  return (
    <label className="text-xs font-medium text-slate-500">{label}
      <Select className="mt-0.5 block w-40" value={v} onChange={(e) => on(Number(e.target.value))}>
        <option value={0}>All</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </Select>
    </label>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" aria-label="Legend">
      {Object.values(STATUS).map((s) => <span key={s.label} className="flex items-center gap-1"><span className={cn("inline-flex h-4 w-4 items-center justify-center rounded text-[10px] font-semibold", s.cls)}>{s.letter}</span>{s.label}{s.label === "Work" && " (brand initials)"}</span>)}
      <span className="flex items-center gap-1"><span className={cn("inline-flex h-4 w-4 items-center justify-center rounded text-[10px]", ISSUE_CLS.YELLOW)}>!</span>Preference violation</span>
      <span className="flex items-center gap-1"><span className={cn("inline-flex h-4 w-4 items-center justify-center rounded text-[10px]", ISSUE_CLS.RED)}>!</span>Mandatory coverage gap</span>
      <span className="flex items-center gap-1"><span className={cn("inline-flex h-4 w-4 items-center justify-center rounded text-[10px]", ISSUE_CLS.ORANGE)}>!</span>Resource conflict</span>
    </div>
  );
}
