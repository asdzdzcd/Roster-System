import * as Popover from "@radix-ui/react-popover";
import { useEffect, useState } from "react";
import { useCellEdit } from "@/api/hooks";
import type { CellEditPreview, RosterPayload } from "@/api/types";
import { fmtDate } from "@/lib/dates";
import { PreviewPanel } from "./ConflictDrawer";
import { Button, Select } from "./ui";

const OPTIONS = [["WORK", "Work"], ["STANDBY", "Standby"], ["WEEKLY_OFF", "Weekly off"]] as const;

/** Cell-edit popover: change status/brand, see the validator's before/after, block impossible edits. */
export function CellPopover({ r, employeeId, date, anchor, onClose }: {
  r: RosterPayload; employeeId: number; date: string; anchor: HTMLElement; onClose: () => void;
}) {
  const emp = r.employees.find((e) => e.id === employeeId)!;
  const cur = r.cells.find((c) => c.employee_id === employeeId && c.date === date);
  const myBrands = r.brands.filter((b) => r.assignments.some((a) => a.employee_id === employeeId && a.brand_id === b.id));
  const [status, setStatus] = useState<string>(cur && ["WORK", "STANDBY", "WEEKLY_OFF"].includes(cur.status) ? cur.status : "WORK");
  const [brand, setBrand] = useState<number | "">(cur?.brand_id ?? myBrands[0]?.id ?? "");
  const [prev, setPrev] = useState<CellEditPreview | null>(null);
  const [ok, setOk] = useState(false);
  const edit = useCellEdit(r.roster!.id);
  const body = { employee_id: employeeId, date, status, brand_id: status === "WORK" && brand !== "" ? brand : null };

  useEffect(() => { // live validation preview whenever the proposal changes
    let live = true;
    edit.mutateAsync({ ...body, preview: true }).then((p) => live && setPrev(p)).catch(() => live && setPrev(null));
    return () => { live = false; };
  }, [status, brand]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Popover.Root open onOpenChange={(o) => !o && onClose()}>
      <Popover.Anchor virtualRef={{ current: anchor }} />
      <Popover.Portal>
        <Popover.Content sideOffset={4} collisionPadding={12} className="z-50 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-lg text-sm space-y-2">
          <div className="font-semibold">{emp.name} <span className="font-normal text-slate-500">· {fmtDate(date)}</span></div>
          <div className="text-xs text-slate-500">Current: {cur ? cur.status.replace("_", " ").toLowerCase() : "none"}</div>
          <div className="flex gap-2">
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              {OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            {status === "WORK" && (
              <Select value={brand} onChange={(e) => setBrand(Number(e.target.value))} aria-label="Brand" className="flex-1 min-w-0">
                {r.brands.map((b) => <option key={b.id} value={b.id}>{b.name}{myBrands.some((m) => m.id === b.id) ? "" : " (not eligible)"}</option>)}
              </Select>
            )}
          </div>
          {prev?.blocked && <div className="rounded bg-red-50 border border-red-200 p-2 text-xs text-red-800" role="alert">Blocked: {prev.block_reason}</div>}
          {prev && !prev.blocked && <PreviewPanel p={prev} title="Validation preview" />}
          {prev?.requires_confirm && (
            <label className="flex items-start gap-2 text-xs text-orange-800"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5" />This creates issues. Apply anyway; they will show on the roster.</label>
          )}
          {edit.error && <div className="text-xs text-red-700">{(edit.error as Error).message}</div>}
          <div className="flex gap-2 justify-end">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!prev || prev.blocked || (prev.requires_confirm && !ok) || edit.isPending}
              onClick={async () => { await edit.mutateAsync({ ...body, confirm: ok }); onClose(); }}>Apply</Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
