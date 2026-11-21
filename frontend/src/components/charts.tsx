// Dependency-free SVG/CSS charts. Static (no animation).
import { cn } from "@/lib/cn";

export interface Seg { label: string; value: number; color: string }

export function Donut({ segs, size = 140, thickness = 16, center, sub }: { segs: Seg[]; size?: number; thickness?: number; center: React.ReactNode; sub?: string }) {
  const total = segs.reduce((a, s) => a + s.value, 0) || 1;
  const r = (size - thickness) / 2, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div className="relative inline-block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={thickness} />
        {segs.filter((s) => s.value > 0).map((s) => {
          const len = (s.value / total) * c;
          const el = <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thickness} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off}><title>{`${s.label}: ${s.value}`}</title></circle>;
          off += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-2xl font-semibold text-slate-900">{center}</div>
        {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}

export function Legend({ segs }: { segs: Seg[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {segs.map((s) => <span key={s.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label} <b className="text-slate-800">{s.value}</b></span>)}
    </div>
  );
}

export function StackBar({ segs, height = 12 }: { segs: Seg[]; height?: number }) {
  const total = segs.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <div className="flex w-full overflow-hidden rounded-full bg-slate-100" style={{ height }}>
      {segs.filter((s) => s.value > 0).map((s) => <div key={s.label} title={`${s.label}: ${s.value}`} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />)}
    </div>
  );
}

export function HBar({ label, value, max = 100, text, tone, left }: { label: string; value: number; max?: number; text?: string; tone?: "ok" | "warn" | "bad" | "info"; left?: React.ReactNode }) {
  const t = tone ?? (value >= 100 ? "ok" : value >= 90 ? "warn" : "bad");
  const col = { ok: "bg-emerald-500", warn: "bg-amber-400", bad: "bg-rose-500", info: "bg-indigo-500" }[t];
  return (
    <div className="flex items-center gap-2 text-xs">
      {left}
      <div className="w-32 shrink-0 truncate text-slate-700" title={label}>{label}</div>
      <div className="h-2 flex-1 rounded-full bg-slate-100"><div className={cn("h-2 rounded-full", col)} style={{ width: `${Math.max(2, Math.min(100, (value / max) * 100))}%` }} /></div>
      <div className="w-12 shrink-0 text-right font-medium text-slate-800">{text ?? `${value}%`}</div>
    </div>
  );
}

/** One bar per day: height = coverage %. Red when below 100. */
export function DayBars({ days, pct, holidays }: { days: string[]; pct: (number | null)[]; holidays: Record<string, string> }) {
  const W = ["M", "T", "W", "T", "F", "S", "S"];
  return (
    <div className="flex h-36 items-end gap-[3px]" role="img" aria-label="Coverage per day">
      {days.map((d, i) => {
        const v = pct[i];
        const wd = (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7;
        return (
          <div key={d} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${d}: ${v === null ? "no required coverage" : v + "%"}${holidays[d] ? ` · ${holidays[d]}` : ""}`}>
            <div className={cn("w-full rounded-t", v === null ? "bg-slate-200" : v >= 100 ? "bg-emerald-400" : v >= 95 ? "bg-amber-400" : "bg-rose-500")} style={{ height: `${v === null ? 6 : Math.max(8, v) * 0.95}px` }} />
            <div className={cn("text-[9px]", holidays[d] ? "font-semibold text-purple-600" : wd >= 5 ? "text-slate-400" : "text-slate-500")}>{Number(d.slice(8))}<div className="text-center">{W[wd]}</div></div>
          </div>
        );
      })}
    </div>
  );
}
