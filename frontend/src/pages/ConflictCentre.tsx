import { useState } from "react";
import { useConflicts, useRoster } from "@/api/hooks";
import type { Issue, Severity } from "@/api/types";
import { ConflictDrawer } from "@/components/ConflictDrawer";
import { Badge, Button, Card, Empty, ErrorState, Spinner } from "@/components/ui";
import { ISSUE_CLS, SEV_LABEL, TYPE_LABEL } from "@/lib/colors";
import { fmtDate, fmtMonth } from "@/lib/dates";
import { cn } from "@/lib/cn";

export default function ConflictCentre({ month, goto }: { month: string; goto: (p: string) => void }) {
  const roster = useRoster(month);
  const rid = roster.data?.roster?.id;
  const q = useConflicts(rid);
  const [sev, setSev] = useState<Severity | "ALL">("ALL");
  const [open, setOpen] = useState<Issue | null>(null);

  if (roster.isLoading || q.isLoading) return <Spinner label="Loading conflicts…" />;
  if (roster.error || q.error) return <ErrorState error={roster.error ?? q.error} retry={() => { roster.refetch(); q.refetch(); }} />;
  if (!rid) return <Empty title={`No roster for ${fmtMonth(month)}`} hint="Generate a roster first." action={<Button variant="primary" onClick={() => goto("generate")}>Generate Roster</Button>} />;
  const all = q.data ?? [];
  const rows = all.filter((i) => sev === "ALL" || i.severity === sev);
  const count = (s: Severity) => all.filter((i) => i.severity === s).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div><h1 className="text-xl font-semibold text-slate-900">Conflict Centre</h1><p className="text-sm text-slate-500">{fmtMonth(month)}: every issue, most severe first</p></div>
        <div className="ml-auto flex gap-1">
          {(["ALL", "RED", "ORANGE", "YELLOW"] as const).map((s) => (
            <button key={s} onClick={() => setSev(s)} aria-pressed={sev === s}
              className={cn("rounded-md border px-2.5 py-1 text-xs", sev === s ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600")}>
              {s === "ALL" ? `All (${all.length})` : `${SEV_LABEL[s]} (${count(s)})`}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <Card><Empty title={all.length === 0 ? "No conflicts" : "Nothing in this filter"} hint={all.length === 0 ? "All required coverage is met and no resource conflicts exist." : undefined} /></Card>
      ) : (
        <Card className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>{["Severity", "Issue", "Brand", "Process", "Date", "Required", "Available", "Reason", "Possible resolution", ""].map((h) => <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.key} className="border-t border-slate-100 align-top hover:bg-slate-50">
                  <td className="px-3 py-2"><Badge className={ISSUE_CLS[i.severity]}>{SEV_LABEL[i.severity]}</Badge></td>
                  <td className="px-3 py-2 whitespace-nowrap">{TYPE_LABEL[i.type]}</td>
                  <td className="px-3 py-2">{i.brand ?? i.employee ?? "—"}</td>
                  <td className="px-3 py-2">{i.process ?? "—"}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(i.date)}</td>
                  <td className="px-3 py-2">{i.required ?? "—"}</td>
                  <td className="px-3 py-2">{i.available ?? "—"}</td>
                  <td className="px-3 py-2 min-w-[14rem]">{i.reason}</td>
                  <td className="px-3 py-2 min-w-[10rem]">{i.resolution}</td>
                  <td className="px-3 py-2"><Button onClick={() => setOpen(i)}>{i.type === "COVERAGE_GAP" ? "Resolve" : "Details"}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {open && <ConflictDrawer keys={[open.key]} rosterId={rid} onClose={() => setOpen(null)} />}
    </div>
  );
}
