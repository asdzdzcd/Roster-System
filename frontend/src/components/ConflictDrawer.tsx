import { CheckCircle2, XCircle, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useAlternatives, useResolve } from "@/api/hooks";
import type { Preview, Swap } from "@/api/types";
import { SEV_LABEL, TYPE_LABEL, ISSUE_CLS } from "@/lib/colors";
import { fmtDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Badge, Button, Drawer, ErrorState, Spinner } from "./ui";

export function PreviewPanel({ p, title = "Before / after" }: { p: Preview; title?: string }) {
  const better = p.coverage_after >= p.coverage_before;
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
      <div className="text-xs font-medium text-slate-500 mb-1">{title}</div>
      <div className="flex items-center gap-2 font-medium">
        Coverage {p.coverage_before}% <ArrowRight className="h-3.5 w-3.5" />
        <span className={better ? "text-green-700" : "text-red-700"}>{p.coverage_after}%</span>
      </div>
      <div className="mt-1 text-xs text-slate-600">{p.removed.length} issue(s) removed, {p.added.length} added</div>
      {p.added.slice(0, 4).map((i) => <div key={i.key} className="text-xs text-red-700">+ {TYPE_LABEL[i.type]}: {i.reason}</div>)}
      {p.removed.slice(0, 4).map((i) => <div key={i.key} className="text-xs text-green-700">− {TYPE_LABEL[i.type]}: {i.brand ?? i.employee} {fmtDate(i.date)}</div>)}
    </div>
  );
}

type Pending = { action: "REASSIGN" | "SWAP"; employee_id: number; off_on?: string; label: string; preview: Preview };

/** One gap (or several gaps of the same cell). Used by the Roster grid and the Conflict Centre. */
export function ConflictDrawer({ keys, rosterId, onClose }: { keys: string[]; rosterId: number; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const key = keys[Math.min(idx, keys.length - 1)] ?? null;
  const [done, setDone] = useState<string | null>(null);
  const [showAlt, setShowAlt] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const alt = useAlternatives(done ? null : key, rosterId);
  const resolve = useResolve(key ?? "");

  useEffect(() => { setDone(null); setPending(null); setShowAlt(false); setPicked(null); }, [key]);
  const gap = alt.data?.gap;
  const passing = alt.data?.candidates.filter((c) => c.passes) ?? [];
  const chosen = picked ?? passing[0]?.employee_id ?? null;

  async function preview(action: "REASSIGN" | "SWAP", employee_id: number, label: string, off_on?: string) {
    const r = await resolve.mutateAsync({ action, employee_id, off_on, roster_id: rosterId, preview: true });
    setPending({ action, employee_id, off_on, label, preview: r });
  }
  async function confirm() {
    if (!pending) return;
    const r = await resolve.mutateAsync({ action: pending.action, employee_id: pending.employee_id, off_on: pending.off_on, roster_id: rosterId });
    setDone(r.message ?? "Applied."); setPending(null);
  }
  async function keep() {
    await resolve.mutateAsync({ action: "KEEP", roster_id: rosterId });
    onClose();
  }

  return (
    <Drawer open onClose={onClose} title={gap ? TYPE_LABEL[gap.type] ?? "Conflict" : "Conflict details"}>
      {keys.length > 1 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {keys.map((k, i) => <button key={k} onClick={() => setIdx(i)} className={cn("rounded border px-2 py-0.5 text-xs", i === idx ? "bg-indigo-600 text-white border-indigo-600" : "bg-white")}>{k.split(":")[3] ? `Gap ${i + 1}` : k}</button>)}
        </div>
      )}
      {done && (
        <div className="flex items-start gap-2 rounded-md bg-green-50 border border-green-200 p-3 text-sm text-green-800" role="status">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" /> {done}
        </div>
      )}
      {!done && alt.isLoading && <Spinner />}
      {!done && alt.error && <ErrorState error={alt.error} />}
      {!done && gap && alt.data && (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Item k="Brand" v={gap.brand ?? "—"} /><Item k="Process" v={gap.process ?? "—"} />
            <Item k="Date" v={fmtDate(gap.date)} /><Item k="Severity" v={<Badge className={ISSUE_CLS[gap.severity]}>{SEV_LABEL[gap.severity]}</Badge>} />
            {gap.type === "COVERAGE_GAP" && <><Item k="Required" v={gap.required} /><Item k="Scheduled" v={gap.available} /></>}
          </dl>
          <div><div className="text-xs font-medium text-slate-500">Cause</div><div className="text-sm">{gap.reason}</div></div>

          {gap.type !== "COVERAGE_GAP" ? (
            <div className="text-sm text-slate-600">{alt.data.message}</div>
          ) : (
            <>
              <div>
                <div className="text-xs font-medium text-slate-500 mb-1">Recommended backups</div>
                <ul className="space-y-1.5">
                  {alt.data.candidates.map((c, n) => (
                    <li key={c.employee_id}>
                      <label className={cn("flex items-start gap-2 rounded-md border p-2 text-sm", c.passes ? "border-green-200 bg-green-50/40 cursor-pointer" : "border-slate-200 bg-slate-50 text-slate-500")}>
                        <input type="radio" name="cand" disabled={!c.passes} checked={chosen === c.employee_id} onChange={() => setPicked(c.employee_id)} className="mt-1" />
                        <span className="flex-1">
                          <span className="font-medium text-slate-800">{n + 1}. {c.name}</span> <span className="text-xs text-slate-500">({c.pod})</span>
                          <span className="flex items-center gap-1 text-xs mt-0.5">
                            {c.passes ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> : <XCircle className="h-3.5 w-3.5 text-red-500" />}
                            {c.reason}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>

              {pending && (
                <div className="space-y-2">
                  <PreviewPanel p={pending.preview} title={`Preview: ${pending.label}`} />
                  <div className="flex gap-2">
                    <Button variant="primary" onClick={confirm} disabled={resolve.isPending}>Confirm</Button>
                    <Button onClick={() => setPending(null)}>Cancel</Button>
                  </div>
                </div>
              )}
              {resolve.error && <ErrorState error={resolve.error} />}

              {!pending && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" disabled={!chosen || resolve.isPending}
                    onClick={() => chosen && preview("REASSIGN", chosen, `reassign ${alt.data!.candidates.find((c) => c.employee_id === chosen)?.name}`)}>Reassign</Button>
                  <Button onClick={() => setShowAlt(true)}>View alternatives</Button>
                  <Button variant="ghost" onClick={keep}>Keep unresolved</Button>
                </div>
              )}

              {showAlt && !pending && (
                <div className="rounded-md border border-slate-200 p-3 space-y-2" aria-live="polite">
                  <div className="text-xs font-medium text-slate-500">Weekly-off swap</div>
                  {alt.data.swaps.length > 0 ? alt.data.swaps.map((s: Swap) => (
                    <div key={s.employee_id + s.off_on} className="text-sm space-y-1">
                      <div>{s.reason}</div>
                      <Button onClick={() => preview("SWAP", s.employee_id, `swap ${s.name}`, s.off_on)}>Preview swap</Button>
                    </div>
                  )) : (
                    <div className="text-sm">{passing.length > 0 ? "A direct reassignment is available, so no swap is needed." : alt.data.message}</div>
                  )}
                  {alt.data.state === "UNRESOLVABLE" && <Badge className="bg-red-100 text-red-800">UNRESOLVABLE</Badge>}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}

const Item = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div><dt className="text-xs font-medium text-slate-500">{k}</dt><dd>{v}</dd></div>
);
