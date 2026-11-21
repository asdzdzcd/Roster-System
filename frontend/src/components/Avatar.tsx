import { Star } from "lucide-react";

// Friendly deterministic "character" per employee: same id always gives the same face.
const BG = ["#c7d2fe", "#bbf7d0", "#fde68a", "#fbcfe8", "#bae6fd", "#fed7aa", "#ddd6fe", "#a7f3d0"];
const SKIN = ["#f5d0b5", "#e8b794", "#c98f68", "#a56b45", "#f0c9a8", "#8d5a3b"];
const HAIR = ["#1f2937", "#4b2e1e", "#92400e", "#111827", "#6b21a8", "#374151", "#b45309"];

export function Avatar({ id, name, size = 32, lead = false }: { id: number; name: string; size?: number; lead?: boolean }) {
  const bg = BG[id % BG.length], skin = SKIN[(id * 3) % SKIN.length], hair = HAIR[(id * 5) % HAIR.length];
  const style = id % 4;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} title={name}>
      <svg viewBox="0 0 40 40" width={size} height={size} role="img" aria-label={name} className="rounded-full">
        <rect width="40" height="40" fill={bg} />
        <path d="M6 40c1-9 7-12 14-12s13 3 14 12z" fill={hair} opacity=".85" />
        <circle cx="20" cy="18" r="9" fill={skin} />
        {style === 0 && <path d="M11 17c0-7 5-10 9-10s9 3 9 10c-3-3-6-4-9-4s-6 1-9 4z" fill={hair} />}
        {style === 1 && <path d="M11 19c-2-9 4-13 9-13s11 4 9 13c-1-4-3-6-9-6s-8 2-9 6z" fill={hair} />}
        {style === 2 && <><path d="M11 16c1-6 5-8 9-8s8 2 9 8c-4-2-14-2-18 0z" fill={hair} /><circle cx="29" cy="11" r="3" fill={hair} /></>}
        {style === 3 && <path d="M11 18c0-8 4-11 9-11s9 3 9 11c-1-5-4-7-9-7s-8 2-9 7z" fill={hair} />}
        <circle cx="16.5" cy="19" r="1.2" fill="#111827" /><circle cx="23.5" cy="19" r="1.2" fill="#111827" />
        <path d="M16.5 23c1.2 1.6 5.8 1.6 7 0" stroke="#7c2d12" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </svg>
      {lead && <span className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 ring-2 ring-white" title="Pod lead"><Star className="h-2 w-2 text-white" fill="white" /></span>}
    </span>
  );
}
