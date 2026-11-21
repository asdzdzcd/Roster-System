import { useState } from "react";
import { api } from "@/api/client";
import { useAssignments, useBrands, useEmployees, useHolidays, usePods, useProcesses, useRequirements } from "@/api/hooks";
import type { Assignment, Brand, CalType, Employee, Holiday, Pod, Process, Requirement } from "@/api/types";
import { Field, Input, Select } from "@/components/ui";
import { WD, fmtDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { CrudTable, FormShell, useSave } from "./shared";

const CAL_LABEL: Record<CalType, string> = { ALL_365: "365 days", ALL_EXCEPT_HOLIDAYS: "Daily except holidays", EXCEPT_SUNDAY_AND_HOLIDAYS: "Except Sundays & holidays" };
const DELETE_WARN = "This also removes dependent assignments, rules and roster cells, and affects the current roster.";

/** Sync an employee's / process's assignment rows to the chosen set (create missing, delete removed). */
async function syncAssignments(existing: Assignment[], wanted: Assignment[], same: (a: Assignment) => boolean) {
  const have = existing.filter(same);
  for (const a of have) if (!wanted.some((w) => w.employee_id === a.employee_id && w.process_id === a.process_id)) await api(`/assignments/${a.id}`, { method: "DELETE" });
  for (const w of wanted) if (!have.some((a) => a.employee_id === w.employee_id && a.process_id === w.process_id)) await api("/assignments", { method: "POST", body: w });
}

export function EmployeesTab() {
  const emps = useEmployees(), pods = usePods(), brands = useBrands(), procs = useProcesses(), asg = useAssignments();
  const podName = (id: number) => pods.data?.find((p) => p.id === id)?.name ?? "";
  const leadIds = new Set(pods.data?.map((p) => p.lead_employee_id));
  return (
    <CrudTable<Employee> title="Employees" noun="employee" path="employees" rows={emps.data} loading={emps.isLoading || asg.isLoading} error={emps.error}
      warn={DELETE_WARN}
      cols={[
        { head: "Name", cell: (e) => <>{e.name}{leadIds.has(e.id) && <span className="ml-1.5 rounded bg-indigo-100 px-1.5 text-[11px] text-indigo-700">Pod lead</span>}</> },
        { head: "Pod", cell: (e) => podName(e.pod_id) },
        { head: "Prefers off", cell: (e) => (e.preferred_off_weekdays.length ? e.preferred_off_weekdays.map((d) => WD[d]).join(", ") : "—") },
        { head: "Processes", cell: (e) => asg.data?.filter((a) => a.employee_id === e.id).length ?? 0 },
      ]}
      form={(row, done) => <EmployeeForm row={row} done={done} pods={pods.data ?? []} brands={brands.data ?? []} procs={procs.data ?? []} asg={asg.data ?? []} />} />
  );
}

function EmployeeForm({ row, done, pods, brands, procs, asg }: { row: Employee | null; done: () => void; pods: Pod[]; brands: Brand[]; procs: Process[]; asg: Assignment[] }) {
  const save = useSave("employees");
  const [name, setName] = useState(row?.name ?? "");
  const [pod, setPod] = useState(row?.pod_id ?? pods[0]?.id ?? 0);
  const [off, setOff] = useState<number[]>(row?.preferred_off_weekdays ?? []);
  const [maxc, setMaxc] = useState(row?.max_consecutive_work_days ?? 6);
  const [sel, setSel] = useState<Set<number>>(new Set(asg.filter((a) => a.employee_id === row?.id).map((a) => a.process_id)));
  const toggle = (p: number) => setSel((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });
  const [err, setErr] = useState<unknown>(null);
  return (
    <FormShell saving={save.isPending} error={err ?? save.error} onCancel={done} valid={!!name.trim() && !!pod}
      onSubmit={async () => {
        try {
          setErr(null);
          const saved = await save.mutateAsync({ id: row?.id, body: { name, pod_id: pod, is_pod_lead: row?.is_pod_lead ?? false, preferred_off_weekdays: off, max_consecutive_work_days: maxc } });
          const id = row?.id ?? saved.id;
          const wanted = procs.filter((p) => sel.has(p.id)).map((p) => ({ employee_id: id, brand_id: p.brand_id, process_id: p.id }));
          await syncAssignments(asg, wanted, (a) => a.employee_id === id);
          done();
        } catch (e) { setErr(e); }
      }}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="Pod"><Select className="w-full" value={pod} onChange={(e) => setPod(Number(e.target.value))}>{pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Max consecutive work days"><Input type="number" min={1} max={14} value={maxc} onChange={(e) => setMaxc(Number(e.target.value))} /></Field>
      </div>
      <div><div className="mb-1 text-xs font-medium text-slate-600">Preferred weekly-off weekdays</div>
        <div className="flex gap-1">{WD.map((w, i) => (
          <button type="button" key={w} aria-pressed={off.includes(i)} onClick={() => setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]))}
            className={cn("rounded border px-2 py-1 text-xs", off.includes(i) ? "bg-indigo-600 text-white border-indigo-600" : "bg-white")}>{w}</button>))}</div></div>
      <div><div className="mb-1 text-xs font-medium text-slate-600">Assignments (brand → processes this employee is eligible for)</div>
        <div className="max-h-56 overflow-auto rounded-md border border-slate-200 p-2 space-y-1.5">
          {brands.map((b) => (
            <div key={b.id} className="text-sm"><span className="font-medium">{b.name}</span>
              <span className="ml-2 inline-flex flex-wrap gap-x-3">{procs.filter((p) => p.brand_id === b.id).map((p) => (
                <label key={p.id} className="inline-flex items-center gap-1 text-xs"><input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} />{p.name}</label>))}</span></div>))}
        </div></div>
    </FormShell>
  );
}

export function BrandsTab() {
  const q = useBrands(), procs = useProcesses();
  return (
    <CrudTable<Brand> title="Brands" noun="brand" path="brands" rows={q.data} loading={q.isLoading} error={q.error} warn={DELETE_WARN}
      cols={[{ head: "Name", cell: (b) => b.name }, { head: "Processes", cell: (b) => procs.data?.filter((p) => p.brand_id === b.id).map((p) => p.name).join(", ") }]}
      form={(row, done) => <SimpleName row={row} done={done} path="brands" />} />
  );
}
function SimpleName({ row, done, path }: { row: { id: number; name: string } | null; done: () => void; path: string }) {
  const save = useSave(path); const [name, setName] = useState(row?.name ?? "");
  return <FormShell saving={save.isPending} error={save.error} onCancel={done} valid={!!name.trim()} onSubmit={async () => { await save.mutateAsync({ id: row?.id, body: { name } }); done(); }}>
    <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field></FormShell>;
}

export function ProcessesTab() {
  const q = useProcesses(), brands = useBrands(), emps = useEmployees(), asg = useAssignments();
  const bn = (id: number) => brands.data?.find((b) => b.id === id)?.name ?? "";
  return (
    <CrudTable<Process> title="Processes" noun="process" path="processes" rows={q.data} loading={q.isLoading} error={q.error} warn={DELETE_WARN}
      cols={[{ head: "Brand", cell: (p) => bn(p.brand_id) }, { head: "Process", cell: (p) => p.name }, { head: "Operating calendar", cell: (p) => CAL_LABEL[p.calendar_type] },
        { head: "Eligible employees", cell: (p) => asg.data?.filter((a) => a.process_id === p.id).length ?? 0 }]}
      form={(row, done) => <ProcessForm row={row} done={done} brands={brands.data ?? []} emps={emps.data ?? []} asg={asg.data ?? []} />} />
  );
}
function ProcessForm({ row, done, brands, emps, asg }: { row: Process | null; done: () => void; brands: Brand[]; emps: Employee[]; asg: Assignment[] }) {
  const save = useSave("processes");
  const [brand, setBrand] = useState(row?.brand_id ?? brands[0]?.id ?? 0);
  const [name, setName] = useState(row?.name ?? "");
  const [cal, setCal] = useState<CalType>(row?.calendar_type ?? "ALL_EXCEPT_HOLIDAYS");
  const [sel, setSel] = useState<Set<number>>(new Set(asg.filter((a) => a.process_id === row?.id).map((a) => a.employee_id)));
  const [err, setErr] = useState<unknown>(null);
  return (
    <FormShell saving={save.isPending} error={err ?? save.error} onCancel={done} valid={!!name.trim() && !!brand}
      onSubmit={async () => {
        try {
          setErr(null);
          const saved = await save.mutateAsync({ id: row?.id, body: { brand_id: brand, name, calendar_type: cal } });
          const id = row?.id ?? saved.id;
          const wanted = emps.filter((e) => sel.has(e.id)).map((e) => ({ employee_id: e.id, brand_id: brand, process_id: id }));
          await syncAssignments(asg, wanted, (a) => a.process_id === id);
          done();
        } catch (e) { setErr(e); }
      }}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Brand"><Select className="w-full" value={brand} onChange={(e) => setBrand(Number(e.target.value))}>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
        <Field label="Process name"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
        <Field label="Operating calendar"><Select className="w-full" value={cal} onChange={(e) => setCal(e.target.value as CalType)}>{Object.entries(CAL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
      </div>
      <div><div className="mb-1 text-xs font-medium text-slate-600">Eligible employees</div>
        <div className="max-h-48 overflow-auto rounded-md border border-slate-200 p-2 grid grid-cols-2 gap-1">
          {emps.map((e) => <label key={e.id} className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={sel.has(e.id)} onChange={() => setSel((s) => { const n = new Set(s); n.has(e.id) ? n.delete(e.id) : n.add(e.id); return n; })} />{e.name}</label>)}
        </div></div>
    </FormShell>
  );
}

export function PodsTab() {
  const q = usePods(), emps = useEmployees();
  return (
    <CrudTable<Pod> title="Pods" noun="pod" path="pods" rows={q.data} loading={q.isLoading} error={q.error} warn="A pod can only be deleted when it has no employees."
      cols={[{ head: "Pod", cell: (p) => p.name }, { head: "Pod lead", cell: (p) => emps.data?.find((e) => e.id === p.lead_employee_id)?.name ?? "—" },
        { head: "Employees", cell: (p) => emps.data?.filter((e) => e.pod_id === p.id).length }]}
      form={(row, done) => <PodForm row={row} done={done} emps={emps.data ?? []} />} />
  );
}
function PodForm({ row, done, emps }: { row: Pod | null; done: () => void; emps: Employee[] }) {
  const save = useSave("pods"); const [name, setName] = useState(row?.name ?? ""); const [lead, setLead] = useState<number>(row?.lead_employee_id ?? 0);
  return <FormShell saving={save.isPending} error={save.error} onCancel={done} valid={!!name.trim()}
    onSubmit={async () => { await save.mutateAsync({ id: row?.id, body: { name, lead_employee_id: lead || null } }); done(); }}>
    <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
    {row && <Field label="Pod lead (backup pool)"><Select className="w-full" value={lead} onChange={(e) => setLead(Number(e.target.value))}><option value={0}>None</option>{emps.filter((e) => e.pod_id === row.id).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>}
  </FormShell>;
}

export function RulesTab() {
  const q = useRequirements(), procs = useProcesses(), brands = useBrands();
  const label = (pid: number) => { const p = procs.data?.find((x) => x.id === pid); return p ? `${brands.data?.find((b) => b.id === p.brand_id)?.name} / ${p.name}` : ""; };
  return (
    <CrudTable<Requirement> title="Coverage rules" noun="rule" path="coverage-requirements" rows={q.data} loading={q.isLoading} error={q.error} warn="Removing a rule falls back to the next one (date → weekday → default)."
      cols={[{ head: "Process", cell: (r) => label(r.process_id) }, { head: "Applies to", cell: (r) => (r.on_date ? `Date ${fmtDate(r.on_date)}` : r.weekday !== null ? `Every ${WD[r.weekday]}` : "Default") }, { head: "Min required", cell: (r) => r.min_required }]}
      form={(row, done) => <RuleForm row={row} done={done} procs={procs.data ?? []} label={label} />} />
  );
}
function RuleForm({ row, done, procs, label }: { row: Requirement | null; done: () => void; procs: Process[]; label: (id: number) => string }) {
  const save = useSave("coverage-requirements");
  const [pid, setPid] = useState(row?.process_id ?? procs[0]?.id ?? 0);
  const [kind, setKind] = useState<"default" | "weekday" | "date">(row?.on_date ? "date" : row?.weekday != null ? "weekday" : "default");
  const [wd, setWd] = useState(row?.weekday ?? 0); const [date, setDate] = useState(row?.on_date ?? ""); const [min, setMin] = useState(row?.min_required ?? 1);
  return <FormShell saving={save.isPending} error={save.error} onCancel={done} valid={kind !== "date" || !!date}
    onSubmit={async () => { await save.mutateAsync({ id: row?.id, body: { process_id: pid, weekday: kind === "weekday" ? wd : null, on_date: kind === "date" ? date : null, min_required: min } }); done(); }}>
    <Field label="Process"><Select className="w-full" value={pid} onChange={(e) => setPid(Number(e.target.value))}>{procs.map((p) => <option key={p.id} value={p.id}>{label(p.id)}</option>)}</Select></Field>
    <div className="grid grid-cols-3 gap-3">
      <Field label="Applies to"><Select className="w-full" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="default">Default</option><option value="weekday">Weekday</option><option value="date">Specific date</option></Select></Field>
      {kind === "weekday" && <Field label="Weekday"><Select className="w-full" value={wd} onChange={(e) => setWd(Number(e.target.value))}>{WD.map((w, i) => <option key={w} value={i}>{w}</option>)}</Select></Field>}
      {kind === "date" && <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>}
      <Field label="Min required"><Input type="number" min={0} value={min} onChange={(e) => setMin(Number(e.target.value))} /></Field>
    </div>
    <p className="text-xs text-slate-500">Priority: specific date, then weekday, then default.</p>
  </FormShell>;
}

export function HolidaysTab() {
  const q = useHolidays();
  return (
    <CrudTable<Holiday> title="Public holidays" noun="holiday" path="holidays" rows={q.data} loading={q.isLoading} error={q.error} warn="Closed processes on this date will need coverage again."
      cols={[{ head: "Date", cell: (h) => `${fmtDate(h.date)} ${h.date.slice(0, 4)} (${WD[(new Date(h.date + "T00:00:00Z").getUTCDay() + 6) % 7]})` }, { head: "Name", cell: (h) => h.name }]}
      form={(row, done) => <HolidayForm row={row} done={done} />} />
  );
}
function HolidayForm({ row, done }: { row: Holiday | null; done: () => void }) {
  const save = useSave("holidays"); const [date, setDate] = useState(row?.date ?? ""); const [name, setName] = useState(row?.name ?? "");
  return <FormShell saving={save.isPending} error={save.error} onCancel={done} valid={!!date && !!name.trim()} onSubmit={async () => { await save.mutateAsync({ id: row?.id, body: { date, name } }); done(); }}>
    <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
    <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field></FormShell>;
}
