import { Play } from "lucide-react";
import { useState } from "react";
import { useGenerate, useMeta, useRoster } from "@/api/hooks";
import { Badge, Button, Card, ErrorState, Field, Input } from "@/components/ui";
import { fmtMonth } from "@/lib/dates";

const RESULT = {
  FEASIBLE: { label: "Feasible", cls: "bg-green-100 text-green-800", text: "Every required slot is covered and all hard rules hold." },
  CONFLICTS_FOUND: { label: "Conflicts found", cls: "bg-orange-100 text-orange-800", text: "Best possible roster generated. The unmet slots are listed in the Conflict Centre." },
  INFEASIBLE: { label: "Infeasible", cls: "bg-red-100 text-red-800", text: "" },
} as const;

export default function GenerateRoster({ month, setMonth, goto }: { month: string; setMonth: (m: string) => void; goto: (p: string) => void }) {
  const gen = useGenerate();
  const meta = useMeta();
  const existing = useRoster(month).data?.roster;
  const [confirm, setConfirm] = useState(false);
  const res = gen.data;
  const run = () => { setConfirm(false); gen.mutate(month); };
  return (
    <div className="max-w-2xl space-y-4">
      <div><h1 className="text-xl font-semibold text-slate-900">Generate Roster</h1><p className="text-sm text-slate-500">Pick a month and let the solver build it</p></div>
      <Card className="p-4 space-y-3">
        <Field label="Month"><Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="max-w-[12rem]" /></Field>
        <p className="text-xs text-slate-500">The solver respects leave, eligibility, calendars and the rest rule, and treats required coverage as the top priority. Time limit {meta.data?.solver_time_limit_s ?? "…"} s.</p>
        {existing && <p className="text-xs text-orange-700">A {existing.status.toLowerCase()} roster exists for {fmtMonth(month)}. Regenerating replaces it and discards manual edits.</p>}
        {confirm ? (
          <div className="flex items-center gap-2 text-sm">Replace the existing roster? <Button variant="danger" onClick={run}>Yes, regenerate</Button><Button onClick={() => setConfirm(false)}>Cancel</Button></div>
        ) : (
          <Button variant="primary" disabled={gen.isPending} onClick={() => (existing ? setConfirm(true) : run())}><Play className="h-4 w-4" />{existing ? "Regenerate" : "Generate"} roster</Button>
        )}
      </Card>
      {gen.isPending && <Card className="p-4 text-sm text-slate-600" role="status">Solving {fmtMonth(month)}… this can take several seconds.</Card>}
      {gen.error && <ErrorState error={gen.error} />}
      {res && !gen.isPending && (
        <Card className="p-4 space-y-3" aria-live="polite">
          <div className="flex items-center gap-2"><Badge className={RESULT[res.result].cls}>{RESULT[res.result].label}</Badge><span className="text-sm text-slate-600">{fmtMonth(month)}</span></div>
          <p className="text-sm">{res.result === "INFEASIBLE" ? res.message : RESULT[res.result].text}</p>
          {res.result !== "INFEASIBLE" && (
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Stat k="Coverage" v={`${res.coverage_pct}%`} /><Stat k="Coverage gaps" v={res.gaps} />
              <Stat k="Resource conflicts" v={res.resource_conflicts} /><Stat k="Preference violations" v={res.preference_violations} />
            </dl>
          )}
          {res.result !== "INFEASIBLE" && (
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => goto("roster")}>Open roster</Button>
              <Button onClick={() => goto("conflicts")}>Conflict Centre</Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
const Stat = ({ k, v }: { k: string; v: React.ReactNode }) => <div><dt className="text-xs text-slate-500">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>;
