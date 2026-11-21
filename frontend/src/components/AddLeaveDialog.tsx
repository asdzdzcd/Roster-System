import { useState } from "react";
import { useAddLeave } from "@/api/hooks";
import type { LeaveImpact, RosterPayload } from "@/api/types";
import { fmtDate } from "@/lib/dates";
import { Button, ErrorState, Field, Input, Modal, Select } from "./ui";

export function AddLeaveDialog({ r, onClose, onReview }: { r: RosterPayload; onClose: () => void; onReview: (keys: string[]) => void }) {
  const [emp, setEmp] = useState<number>(r.employees[0]?.id ?? 0);
  const [date, setDate] = useState(r.days[0]);
  const [type, setType] = useState("LEAVE");
  const add = useAddLeave();
  const impact: LeaveImpact | undefined = add.data?.impact;
  return (
    <Modal open onClose={onClose} title="Add leave / comp-off">
      {!impact ? (
        <div className="space-y-3">
          <Field label="Employee"><Select className="w-full" value={emp} onChange={(e) => setEmp(Number(e.target.value))}>{r.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Type"><Select className="w-full" value={type} onChange={(e) => setType(e.target.value)}><option value="LEAVE">Leave</option><option value="COMP_OFF">Comp-off</option></Select></Field>
          <p className="text-xs text-slate-500">Anything added is treated as approved. The roster is re-checked immediately.</p>
          {add.error && <ErrorState error={add.error} />}
          <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={add.isPending || !date} onClick={() => add.mutate({ employee_id: emp, date, type })}>Add and check impact</Button></div>
        </div>
      ) : (
        <div className="space-y-3 text-sm" aria-live="polite">
          {impact.roster_exists ? (
            <>
              <div>Coverage {impact.coverage_before}% → <b className={impact.new_gaps.length ? "text-red-700" : "text-green-700"}>{impact.coverage_after}%</b></div>
              {impact.new_gaps.length === 0 ? <div className="text-green-700">No coverage was lost.</div> : (
                <>
                  <div className="font-medium">{impact.new_gaps.length} coverage gap(s) in {impact.affected_brands.join(", ")}</div>
                  <ul className="list-disc pl-5 text-slate-600">{impact.new_gaps.map((g) => <li key={g.key}>{g.brand} / {g.process}, {fmtDate(g.date)} (needs {g.required}, has {g.available})</li>)}</ul>
                  <div className="text-slate-600">{impact.other_dates.length ? `Also affects other days: ${impact.other_dates.map(fmtDate).join(", ")}.` : "Only the leave day is affected."}</div>
                </>
              )}
            </>
          ) : <div>Saved. No roster exists for that month yet.</div>}
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Close</Button>
            {impact.new_gaps.length > 0 && <Button variant="primary" onClick={() => { onReview(impact.new_gaps.map((g) => g.key)); onClose(); }}>Review gaps</Button>}
          </div>
        </div>
      )}
    </Modal>
  );
}
