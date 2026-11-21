export const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const wdOf = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;   // 0 = Mon
export const dayNum = (iso: string) => Number(iso.slice(8, 10));
export const fmtDate = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const fmtMonth = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
