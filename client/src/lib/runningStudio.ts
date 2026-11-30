import { toHKDateString } from "./hkTime";

export function parseSavedRunningPace(value: unknown): number | null {
  if (value == null || value === "") return null;
  const text = String(value).trim();
  if (/^\d+:[0-5]\d(?:\.\d+)?$/.test(text)) {
    const [minutes, seconds] = text.split(":").map(Number);
    const result = minutes * 60 + seconds;
    return result > 0 ? result : null;
  }
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const result = Number(text) * 60;
  return result > 0 && Number.isFinite(result) ? result : null;
}
export function formatRunningPace(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return "—";
  const rounded = Math.round(value);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}/km`;
}
export type ShoeState = "Retired" | "Active" | "Not Yet Opened";
export function runningShoeStatus(shoe: Record<string, unknown>): ShoeState {
  return shoe.retirement_date ? "Retired" : shoe.firstusedate ? "Active" : "Not Yet Opened";
}
export function raceFinishSeconds(race: Record<string, unknown>): number | null {
  const hasFields = [race.finish_hr, race.finish_min, race.finish_sec].some(value => value != null && value !== "");
  if (hasFields) {
    const parts = [race.finish_hr ?? 0, race.finish_min ?? 0, race.finish_sec ?? 0].map(Number);
    if (parts.some(value => !Number.isFinite(value) || value < 0)) return null;
    const seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    return seconds > 0 ? seconds : null;
  }
  const text = String(race.finish_time ?? "").trim();
  if (!/^\d+:[0-5]\d(?::[0-5]\d)?$/.test(text)) return null;
  const parts = text.split(":").map(Number);
  return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
}
/** Prior all-time best at the same recorded distance, strictly before this HK day.
 * Do not claim an improvement from a slower current record or same-day unknown order.
 */
export function runningPBImprovement(pb: Record<string, unknown>, races: Array<Record<string, unknown>>): number | null {
  const current = raceFinishSeconds(pb);
  const distance = Number(pb.distance_km);
  const day = toHKDateString(pb.date as string);
  if (current == null || !distance || !day) return null;
  const previous = races.filter(race => Number(race.id) !== Number(pb.id)
    && Number(race.distance_km) === distance && toHKDateString(race.date as string) < day)
    .map(raceFinishSeconds).filter((seconds): seconds is number => seconds != null);
  if (!previous.length) return null;
  const improvement = Math.min(...previous) - current;
  return improvement > 0 ? improvement : null;
}

export function filterRunningSelection(rows: Array<Record<string, unknown>>, type: string, search: string, sort: string) {
  const keyword = search.trim().toLowerCase();
  const filtered = rows.filter(row => (type === "all" || row.running_type === type)
    && (!keyword || [row.running_type, row.route_type, row.running_shoes, row.notes].some(value => String(value ?? "").toLowerCase().includes(keyword))));
  const compareNumber = (a: Record<string, unknown>, b: Record<string, unknown>, key: string, ascending = true) => {
    const x = key === "average_pace" ? parseSavedRunningPace(a[key]) : a[key] == null ? null : Number(a[key]);
    const y = key === "average_pace" ? parseSavedRunningPace(b[key]) : b[key] == null ? null : Number(b[key]);
    if (x == null || !Number.isFinite(x)) return y == null || !Number.isFinite(y) ? 0 : 1;
    if (y == null || !Number.isFinite(y)) return -1;
    return ascending ? x - y : y - x;
  };
  return [...filtered].sort((a, b) => {
    const metric = sort === "distance_desc" ? compareNumber(a, b, "distance_km", false)
      : sort === "pace_asc" ? compareNumber(a, b, "average_pace")
      : sort === "hr_asc" ? compareNumber(a, b, "average_heart_rate") : 0;
    const dates = toHKDateString(a.date as string).localeCompare(toHKDateString(b.date as string));
    return metric || (sort === "date_asc" ? dates : -dates) || Number(b.id) - Number(a.id);
  });
}
