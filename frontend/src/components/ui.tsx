// Small shadcn-style primitives (Radix + Tailwind). Kept in one file so it is easy to read.
import * as Dialog from "@radix-ui/react-dialog";
import * as Tabs from "@radix-ui/react-tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, Inbox, Loader2, X } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const button = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium px-3 py-1.5 border disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500",
  { variants: { variant: {
    primary: "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700",
    outline: "bg-white text-slate-700 border-slate-300 hover:bg-slate-50",
    danger: "bg-white text-red-700 border-red-300 hover:bg-red-50",
    ghost: "border-transparent text-slate-600 hover:bg-slate-100",
  } }, defaultVariants: { variant: "outline" } },
);
export function Button({ className, variant, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button>) {
  return <button className={cn(button({ variant }), className)} {...p} />;
}

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) =>
  <div className={cn("rounded-xl border border-slate-200/80 bg-white shadow-sm", className)} {...p} />;

export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-700", className)}>{children}</span>;
}

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) =>
  <input className={cn("h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm w-full", className)} {...p} />;

export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) =>
  <select className={cn("h-9 rounded-md border border-slate-300 bg-white px-2 text-sm", className)} {...p} />;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}

export function Spinner({ label }: { label?: string }) {
  return <div className="flex items-center gap-2 text-sm text-slate-500 p-6" role="status"><Loader2 className="h-4 w-4 animate-spin" />{label ?? "Loading…"}</div>;
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="flex items-center gap-3 p-6 text-sm text-red-700" role="alert">
      <AlertCircle className="h-4 w-4" /> {error instanceof Error ? error.message : "Something went wrong"}
      {retry && <Button onClick={retry}>Retry</Button>}
    </div>
  );
}
export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 p-10 text-center text-slate-500">
      <Inbox className="h-6 w-6" /><div className="font-medium text-slate-700">{title}</div>{hint && <div className="text-sm">{hint}</div>}{action}
    </div>
  );
}

/** Centered modal. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40 z-40" />
        <Dialog.Content aria-describedby={undefined}
          className={cn("fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-auto rounded-lg bg-white p-5 shadow-xl w-[92vw]", wide ? "max-w-3xl" : "max-w-md")}>
          <div className="flex items-center justify-between mb-3">
            <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
            <Dialog.Close className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Right-hand side drawer (not a new page). */
export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/30 z-40" />
        <Dialog.Content aria-describedby={undefined} className="fixed z-50 right-0 top-0 h-full w-full max-w-[28rem] overflow-auto bg-white shadow-xl border-l border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
            <Dialog.Close className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const TabsRoot = Tabs.Root;
export const TabsList = ({ className, ...p }: Tabs.TabsListProps) =>
  <Tabs.List className={cn("flex gap-1 border-b border-slate-200 overflow-x-auto", className)} {...p} />;
export const TabsTrigger = ({ className, ...p }: Tabs.TabsTriggerProps) =>
  <Tabs.Trigger className={cn("px-3 py-2 text-sm text-slate-500 border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-700 data-[state=active]:font-medium whitespace-nowrap", className)} {...p} />;
export const TabsContent = Tabs.Content;

export function KpiCard({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: string; tone?: "bad" | "ok"; icon?: ReactNode }) {
  return (
    <Card className="p-4 flex items-start gap-3">
      {icon && <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", tone === "bad" ? "bg-rose-50 text-rose-600" : tone === "ok" ? "bg-emerald-50 text-emerald-600" : "bg-indigo-50 text-indigo-600")}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className={cn("mt-0.5 text-2xl font-semibold leading-tight text-slate-900", tone === "bad" && "text-rose-600", tone === "ok" && "text-emerald-600")}>{value}</div>
        {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
      </div>
    </Card>
  );
}
