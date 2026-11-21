import { CalendarDays, LayoutDashboard, ListChecks, Settings2, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useMeta } from "@/api/hooks";
import { Input, Spinner, ErrorState } from "@/components/ui";
import { cn } from "@/lib/cn";
import Configuration from "@/pages/Configuration";
import ConflictCentre from "@/pages/ConflictCentre";
import Dashboard from "@/pages/Dashboard";
import GenerateRoster from "@/pages/GenerateRoster";
import RosterPage from "@/pages/Roster";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "config", label: "Configuration", icon: Settings2 },
  { id: "generate", label: "Generate Roster", icon: ListChecks },
  { id: "roster", label: "Roster", icon: CalendarDays },
  { id: "conflicts", label: "Conflict Centre", icon: TriangleAlert },
] as const;

export default function App() {
  const meta = useMeta();
  const [month, setMonth] = useState("");
  const [page, setPage] = useState<string>(() => location.hash.slice(1) || "dashboard");
  useEffect(() => { if (meta.data && !month) setMonth(meta.data.default_month); }, [meta.data, month]);
  useEffect(() => { location.hash = page; }, [page]);
  if (meta.isLoading || !month) return <Spinner label="Starting…" />;
  if (meta.error) return <ErrorState error={meta.error} retry={() => meta.refetch()} />;
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[110rem] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2">
          <div className="flex items-center gap-2 font-semibold text-slate-900"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white"><CalendarDays className="h-4 w-4" /></span>Smart Roster</div>
          <nav className="flex flex-wrap gap-1" aria-label="Main">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => setPage(n.id)} aria-current={page === n.id ? "page" : undefined}
                className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm", page === n.id ? "bg-indigo-50 text-indigo-700 font-medium" : "text-slate-600 hover:bg-slate-100")}>
                <n.icon className="h-4 w-4" />{n.label}
              </button>))}
          </nav>
          <label className="ml-auto flex items-center gap-2 text-xs text-slate-500">Month
            <Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-8 w-40" />
          </label>
        </div>
      </header>
      <main className="mx-auto max-w-[110rem] p-4">
        {page === "dashboard" && <Dashboard month={month} goto={setPage} />}
        {page === "config" && <Configuration month={month} />}
        {page === "generate" && <GenerateRoster month={month} setMonth={setMonth} goto={setPage} />}
        {page === "roster" && <RosterPage month={month} goto={setPage} />}
        {page === "conflicts" && <ConflictCentre month={month} goto={setPage} />}
      </main>
    </div>
  );
}
