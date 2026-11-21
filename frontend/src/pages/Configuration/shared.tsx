import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "@/api/client";
import { useApiMutation } from "@/api/hooks";
import { Button, Card, Empty, ErrorState, Modal, Spinner } from "@/components/ui";

export function useSave(path: string) {
  return useApiMutation(({ id, body }: { id?: number; body: unknown }) =>
    api<{ id: number }>(id ? `/${path}/${id}` : `/${path}`, { method: id ? "PUT" : "POST", body }));
}
export function useRemove(path: string) {
  return useApiMutation((id: number) => api(`/${path}/${id}`, { method: "DELETE" }));
}

export interface Col<T> { head: string; cell: (r: T) => ReactNode }

/** Table with add / edit / delete. `form` renders the dialog body; `warn` is the delete warning text. */
export function CrudTable<T extends { id: number }>({ title, rows, loading, error, cols, path, form, warn, noun }: {
  title: string; rows?: T[]; loading: boolean; error: unknown; cols: Col<T>[]; path: string; noun: string; warn: string;
  form: (row: T | null, done: () => void) => ReactNode;
}) {
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);
  const del = useRemove(path);
  if (loading) return <Spinner />;
  if (error) return <ErrorState error={error} />;
  return (
    <div className="space-y-3 pt-3">
      <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-700">{title} ({rows?.length ?? 0})</h2>
        <Button variant="primary" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Add {noun}</Button></div>
      {!rows?.length ? <Card><Empty title={`No ${title.toLowerCase()} yet`} /></Card> : (
        <Card className="overflow-auto max-h-[60vh]">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500 sticky top-0"><tr>{cols.map((c) => <th key={c.head} className="px-3 py-2 font-medium">{c.head}</th>)}<th /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                {cols.map((c) => <td key={c.head} className="px-3 py-1.5">{c.cell(r)}</td>)}
                <td className="px-3 py-1.5 text-right whitespace-nowrap">
                  <Button variant="ghost" aria-label="Edit" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" aria-label="Delete" onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4" /></Button>
                </td>
              </tr>))}</tbody>
          </table>
        </Card>
      )}
      {editing && <Modal open onClose={() => setEditing(null)} title={`${editing === "new" ? "Add" : "Edit"} ${noun}`} wide>{form(editing === "new" ? null : editing, () => setEditing(null))}</Modal>}
      {deleting && (
        <Modal open onClose={() => setDeleting(null)} title={`Delete ${noun}?`}>
          <p className="text-sm text-slate-600">{warn}</p>
          {del.error && <ErrorState error={del.error} />}
          <div className="mt-4 flex justify-end gap-2"><Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" disabled={del.isPending} onClick={async () => { await del.mutateAsync(deleting.id); setDeleting(null); }}>Delete</Button></div>
        </Modal>
      )}
    </div>
  );
}

export function FormShell({ onSubmit, onCancel, saving, error, children, valid = true }: {
  onSubmit: () => Promise<void>; onCancel: () => void; saving: boolean; error: unknown; children: ReactNode; valid?: boolean;
}) {
  return (
    <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); await onSubmit(); }}>
      {children}
      {error ? <ErrorState error={error} /> : null}
      <div className="flex justify-end gap-2"><Button type="button" onClick={onCancel}>Cancel</Button><Button type="submit" variant="primary" disabled={saving || !valid}>Save</Button></div>
    </form>
  );
}
