import { hkDateStringToUTC, toHKDateString } from "./hkTime";

export type RawRun = Record<string, unknown>;
export type MetricKey =
  | "distance"
  | "pace"
  | "heartRate"
  | "maxHeartRate"
  | "cadence"
  | "maxCadence"
  | "strideLength"
  | "verticalRatio"
  | "verticalOscillation"
  | "groundContactTime"
  | "calories"
  | "temperature"
  | "humidity"
  | "duration";
export type TrendMetric =
  | "distance"
  | "pace"
  | "heartRate"
  | "cadence"
  | "temperature"
  | "duration";
export const TREND_METRICS: TrendMetric[] = [
  "distance",
  "pace",
  "heartRate",
  "cadence",
  "temperature",
  "duration",
];
export const METRIC_INFO: Record<
  MetricKey,
  { zh: string; en: string; unit: string; color: string }
> = {
  distance: { zh: "距離", en: "Distance", unit: "km", color: "#14b8a6" },
  pace: { zh: "配速", en: "Pace", unit: "s/km", color: "#818cf8" },
  heartRate: {
    zh: "平均心率",
    en: "Average HR",
    unit: "bpm",
    color: "#fb7185",
  },
  maxHeartRate: {
    zh: "最高心率",
    en: "Maximum HR",
    unit: "bpm",
    color: "#e11d48",
  },
  cadence: {
    zh: "平均步頻",
    en: "Average cadence",
    unit: "spm",
    color: "#f59e0b",
  },
  maxCadence: {
    zh: "最高步頻",
    en: "Maximum cadence",
    unit: "spm",
    color: "#d97706",
  },
  strideLength: {
    zh: "步幅",
    en: "Stride length",
    unit: "m",
    color: "#2dd4bf",
  },
  verticalRatio: {
    zh: "垂直比",
    en: "Vertical ratio",
    unit: "%",
    color: "#a78bfa",
  },
  verticalOscillation: {
    zh: "垂直振幅",
    en: "Vertical oscillation",
    unit: "cm",
    color: "#c084fc",
  },
  groundContactTime: {
    zh: "觸地時間",
    en: "Ground contact time",
    unit: "ms",
    color: "#38bdf8",
  },
  calories: { zh: "熱量", en: "Calories", unit: "kcal", color: "#fb923c" },
  temperature: { zh: "氣溫", en: "Temperature", unit: "°C", color: "#38bdf8" },
  humidity: { zh: "濕度", en: "Humidity", unit: "%", color: "#22d3ee" },
  duration: { zh: "時間", en: "Duration", unit: "min", color: "#a78bfa" },
};

/** Strict numeric conversion: blanks, booleans, junk and non-finite values are not zero. */
export function numericValue(
  value: unknown,
  allowZero = false,
  allowNegative = false
): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (
    typeof value === "string" &&
    (!value.trim() || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))
  )
    return null;
  const n = Number(value);
  if (
    !Number.isFinite(n) ||
    (!allowNegative && n < 0) ||
    (!allowZero && n === 0)
  )
    return null;
  return n;
}

/** Storage accepts decimal minutes (5.5) or mm:ss (5:30), returned as seconds/km. */
export function parseRecordedPace(value: unknown): number | null {
  if (typeof value === "string" && value.includes(":")) {
    const match = value.trim().match(/^(\d+):([0-5]\d(?:\.\d+)?)$/);
    if (!match) return null;
    const seconds = Number(match[1]) * 60 + Number(match[2]);
    return seconds > 0 && Number.isFinite(seconds) ? seconds : null;
  }
  const minutes = numericValue(value);
  return minutes === null ? null : minutes * 60;
}

export function formatPaceSeconds(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return "—";
  const rounded = Math.round(value);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

export function formatMetric(
  value: number | null | undefined,
  key: MetricKey
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (key === "pace") return `${formatPaceSeconds(value)} min/km`;
  const decimals = [
    "distance",
    "strideLength",
    "verticalRatio",
    "temperature",
    "duration",
    "verticalOscillation",
  ].includes(key)
    ? 2
    : 0;
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: decimals }).format(value)} ${METRIC_INFO[key].unit}`;
}

export function validHKDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = hkDateStringToUTC(value);
  return (
    Number.isFinite(timestamp) && toHKDateString(new Date(timestamp)) === value
  );
}

/** Date-only stays a HK day. Offset timestamps convert through existing HK helpers.
 * Naive SQL datetimes are interpreted as HK wall time, never the machine timezone.
 */
export function parseRunDate(
  value: unknown
): { day: string; timestamp: number } | null {
  if (typeof value === "string") {
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text))
      return validHKDay(text)
        ? { day: text, timestamp: hkDateStringToUTC(text) }
        : null;
    if (
      !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text) ||
      !validHKDay(text.slice(0, 10))
    )
      return null;
    const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)
      ? text
      : `${text.replace(" ", "T")}+08:00`;
    const timestamp = Date.parse(zoned);
    if (!Number.isFinite(timestamp)) return null;
    const day = toHKDateString(new Date(timestamp));
    return validHKDay(day) ? { day, timestamp } : null;
  }
  if (!(value instanceof Date) && typeof value !== "number") return null;
  const timestamp = value instanceof Date ? value.getTime() : value;
  if (!Number.isFinite(timestamp)) return null;
  const day = toHKDateString(new Date(timestamp));
  return validHKDay(day) ? { day, timestamp } : null;
}

export interface AnalyticsRun {
  raw: RawRun;
  id: number | null;
  day: string | null;
  timestamp: number | null;
  type: string;
  route: string;
  shoe: string;
  metrics: Record<MetricKey, number | null>;
}
const textValue = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

export function recordedDurationSeconds(raw: RawRun): number | null {
  const fields = [raw.hour, raw.minutes, raw.second];
  const present = fields.map(value => value != null && value !== "");
  if (!present.some(Boolean)) return null;
  const values = fields.map((value, i) =>
    present[i] ? numericValue(value, true) : 0
  );
  if (values.some(value => value === null)) return null;
  const total = values[0]! * 3600 + values[1]! * 60 + values[2]!;
  return total > 0 ? total : null;
}

export function normalizeRun(raw: RawRun): AnalyticsRun {
  const date = parseRunDate(raw.date);
  const id = numericValue(raw.id);
  const duration = recordedDurationSeconds(raw);
  return {
    raw,
    id: id !== null && Number.isSafeInteger(id) ? id : null,
    day: date?.day ?? null,
    timestamp: date?.timestamp ?? null,
    type: textValue(raw.running_type),
    route: textValue(raw.route_type),
    shoe: textValue(raw.running_shoes),
    metrics: {
      distance: numericValue(raw.distance_km),
      pace: parseRecordedPace(raw.average_pace),
      heartRate: numericValue(raw.average_heart_rate),
      maxHeartRate: numericValue(raw.maximum_heart_rate),
      cadence: numericValue(raw.average_cadence),
      maxCadence: numericValue(raw.max_cadence),
      strideLength: numericValue(raw.avg_stride_length_m),
      verticalRatio: numericValue(raw.avg_vertical_ratio),
      verticalOscillation: numericValue(raw.vertical_oscillation_cm),
      groundContactTime: numericValue(raw.avg_ground_contact_time_ms),
      calories: numericValue(raw.calories),
      temperature: numericValue(raw.temperature, true, true),
      humidity: (() => {
        const n = numericValue(raw.humidity, true);
        return n !== null && n <= 100 ? n : null;
      })(),
      duration: duration === null ? null : duration / 60,
    },
  };
}

export function chronologicalRuns(runs: AnalyticsRun[]): AnalyticsRun[] {
  return [...runs].sort(
    (a, b) =>
      (a.timestamp ?? Infinity) - (b.timestamp ?? Infinity) ||
      (a.id ?? Infinity) - (b.id ?? Infinity)
  );
}

export interface NumericBin {
  key: string;
  lower: number;
  upper: number;
  zh: string;
  en: string;
}
export const DISTANCE_BINS: NumericBin[] = [
  { key: "under5", lower: 0, upper: 5, zh: "<5 km", en: "<5 km" },
  { key: "5to10", lower: 5, upper: 10, zh: "5–<10 km", en: "5–<10 km" },
  {
    key: "10to21",
    lower: 10,
    upper: 21.1,
    zh: "10–<21.1 km",
    en: "10–<21.1 km",
  },
  {
    key: "21to42",
    lower: 21.1,
    upper: 42.195,
    zh: "21.1–<42.195 km",
    en: "21.1–<42.195 km",
  },
  {
    key: "42plus",
    lower: 42.195,
    upper: Infinity,
    zh: "≥42.195 km",
    en: "≥42.195 km",
  },
];
export const PACE_BINS: NumericBin[] = [
  { key: "under4", lower: 0, upper: 240, zh: "<4:00", en: "<4:00" },
  { key: "4to5", lower: 240, upper: 300, zh: "4:00–<5:00", en: "4:00–<5:00" },
  { key: "5to6", lower: 300, upper: 360, zh: "5:00–<6:00", en: "5:00–<6:00" },
  { key: "6to7", lower: 360, upper: 420, zh: "6:00–<7:00", en: "6:00–<7:00" },
  { key: "7to8", lower: 420, upper: 480, zh: "7:00–<8:00", en: "7:00–<8:00" },
  { key: "8plus", lower: 480, upper: Infinity, zh: "≥8:00", en: "≥8:00" },
];
export const inBin = (value: number | null, bin: NumericBin): boolean =>
  value !== null && value >= bin.lower && value < bin.upper;
export const HEART_RATE_BINS: NumericBin[] = [
  { key: "under100", lower: 0, upper: 100, zh: "<100 bpm", en: "<100 bpm" },
  {
    key: "100to120",
    lower: 100,
    upper: 120,
    zh: "100–<120 bpm",
    en: "100–<120 bpm",
  },
  {
    key: "120to140",
    lower: 120,
    upper: 140,
    zh: "120–<140 bpm",
    en: "120–<140 bpm",
  },
  {
    key: "140to160",
    lower: 140,
    upper: 160,
    zh: "140–<160 bpm",
    en: "140–<160 bpm",
  },
  {
    key: "160to180",
    lower: 160,
    upper: 180,
    zh: "160–<180 bpm",
    en: "160–<180 bpm",
  },
  {
    key: "180plus",
    lower: 180,
    upper: Infinity,
    zh: "≥180 bpm",
    en: "≥180 bpm",
  },
];
export type DatePreset = "all" | "30" | "90" | "365" | "custom";
export interface RunFilters {
  preset: DatePreset;
  from: string;
  to: string;
  type: string;
  route: string;
  shoe: string;
  distanceMin: string;
  distanceMax: string;
  metric: MetricKey;
  metricMin: string;
  metricMax: string;
  month: string;
  distanceBin: string;
  paceBin: string;
  heartRateBin: string;
  brushFrom: string;
  brushTo: string;
}
export function defaultRunFilters(): RunFilters {
  return {
    preset: "all",
    from: "",
    to: "",
    type: "",
    route: "",
    shoe: "",
    distanceMin: "",
    distanceMax: "",
    metric: "pace",
    metricMin: "",
    metricMax: "",
    month: "",
    distanceBin: "",
    paceBin: "",
    heartRateBin: "",
    brushFrom: "",
    brushTo: "",
  };
}
export function datePresetBounds(
  preset: DatePreset,
  today: string
): { from: string; to: string } {
  if (!validHKDay(today)) return { from: "", to: "" };
  if (preset === "custom") return { from: "", to: "" };
  if (preset === "all") return { from: "", to: today };
  const first = new Date(
    hkDateStringToUTC(today) - (Number(preset) - 1) * 86400000
  );
  return { from: toHKDateString(first), to: today };
}
const rangeMatches = (
  value: number | null,
  min: string,
  max: string
): boolean => {
  if (min.trim() === "" && max.trim() === "") return true;
  const lower = min.trim() === "" ? null : numericValue(min, true, true);
  const upper = max.trim() === "" ? null : numericValue(max, true, true);
  if (
    (min.trim() !== "" && lower === null) ||
    (max.trim() !== "" && upper === null)
  )
    return false;
  return (
    value !== null &&
    (lower === null || value >= lower) &&
    (upper === null || value <= upper)
  );
};

/** Every filter is an intersection; no pagination or last-N slicing is applied. */
export function filterRuns(
  runs: AnalyticsRun[],
  filters: RunFilters,
  today: string,
  ignoreBrush = false
): AnalyticsRun[] {
  const bounds =
    filters.preset === "custom"
      ? { from: filters.from, to: filters.to }
      : datePresetBounds(filters.preset, today);
  const selectedDistanceBin = DISTANCE_BINS.find(
    bin => bin.key === filters.distanceBin
  );
  const selectedPaceBin = PACE_BINS.find(bin => bin.key === filters.paceBin);
  const selectedHeartRateBin = HEART_RATE_BINS.find(
    bin => bin.key === filters.heartRateBin
  );
  if (
    [
      bounds.from,
      bounds.to,
      ...(!ignoreBrush ? [filters.brushFrom, filters.brushTo] : []),
    ].some(day => day !== "" && !validHKDay(day))
  )
    return [];
  return chronologicalRuns(
    runs.filter(run => {
      // Missing dates remain visible for unbounded custom ranges only; never invent a date.
      if (bounds.from && (!run.day || run.day < bounds.from)) return false;
      if (bounds.to && (!run.day || run.day > bounds.to)) return false;
      if (
        !ignoreBrush &&
        filters.brushFrom &&
        (!run.day || run.day < filters.brushFrom)
      )
        return false;
      if (
        !ignoreBrush &&
        filters.brushTo &&
        (!run.day || run.day > filters.brushTo)
      )
        return false;
      if (filters.month && run.day?.slice(0, 7) !== filters.month) return false;
      if (filters.type && run.type !== filters.type) return false;
      if (filters.route && run.route !== filters.route) return false;
      if (filters.shoe && run.shoe !== filters.shoe) return false;
      if (
        !rangeMatches(
          run.metrics.distance,
          filters.distanceMin,
          filters.distanceMax
        )
      )
        return false;
      if (
        !rangeMatches(
          run.metrics[filters.metric],
          filters.metricMin,
          filters.metricMax
        )
      )
        return false;
      if (
        selectedDistanceBin &&
        !inBin(run.metrics.distance, selectedDistanceBin)
      )
        return false;
      if (selectedPaceBin && !inBin(run.metrics.pace, selectedPaceBin))
        return false;
      if (
        selectedHeartRateBin &&
        !inBin(run.metrics.heartRate, selectedHeartRateBin)
      )
        return false;
      return true;
    })
  );
}

/** Brush indices become full inclusive HK days, retaining all same-day runs. */
export function brushDateBounds(
  runs: AnalyticsRun[],
  startIndex: number,
  endIndex: number
): { brushFrom: string; brushTo: string } | null {
  if (
    !Number.isInteger(startIndex) ||
    !Number.isInteger(endIndex) ||
    startIndex < 0 ||
    endIndex < startIndex ||
    endIndex >= runs.length
  )
    return null;
  const from = runs[startIndex]?.day,
    to = runs[endIndex]?.day;
  return from && to ? { brushFrom: from, brushTo: to } : null;
}
export function metricRanges(
  runs: AnalyticsRun[],
  metrics: MetricKey[]
): Partial<Record<MetricKey, { min: number; max: number }>> {
  const result: Partial<Record<MetricKey, { min: number; max: number }>> = {};
  for (const metric of metrics) {
    let min = Infinity,
      max = -Infinity;
    for (const run of runs) {
      const value = run.metrics[metric];
      if (value !== null) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
    if (min !== Infinity) result[metric] = { min, max };
  }
  return result;
}
export function normalizeMetric(
  value: number | null,
  range: { min: number; max: number } | undefined
): number | null {
  if (value === null || !range) return null;
  return range.min === range.max
    ? 50
    : ((value - range.min) / (range.max - range.min)) * 100;
}
export function trendRows(
  runs: AnalyticsRun[],
  metrics: TrendMetric[],
  normalized: boolean
) {
  const ordered = chronologicalRuns(runs);
  const ranges = metricRanges(ordered, metrics);
  return ordered.map((run, index) => ({
    ...run,
    index,
    ...Object.fromEntries(
      metrics.map(key => [
        key,
        normalized
          ? normalizeMetric(run.metrics[key], ranges[key])
          : run.metrics[key],
      ])
    ),
  }));
}
export function summarizeRuns(runs: AnalyticsRun[]) {
  let distance = 0,
    distanceSamples = 0,
    durationMinutes = 0,
    durationSamples = 0,
    paceTotal = 0,
    paceSamples = 0,
    hrTotal = 0,
    hrSamples = 0;
  for (const run of runs) {
    const m = run.metrics;
    if (m.distance !== null) {
      distance += m.distance;
      distanceSamples++;
    }
    if (m.duration !== null) {
      durationMinutes += m.duration;
      durationSamples++;
    }
    if (m.pace !== null) {
      paceTotal += m.pace;
      paceSamples++;
    }
    if (m.heartRate !== null) {
      hrTotal += m.heartRate;
      hrSamples++;
    }
  }
  return {
    count: runs.length,
    distance: distanceSamples ? distance : null,
    distanceSamples,
    durationMinutes: durationSamples ? durationMinutes : null,
    durationSamples,
    pace: paceSamples ? paceTotal / paceSamples : null,
    paceSamples,
    heartRate: hrSamples ? hrTotal / hrSamples : null,
    hrSamples,
  };
}
export function monthlyDistance(runs: AnalyticsRun[]) {
  const groups = new Map<string, AnalyticsRun[]>();
  for (const run of runs)
    if (run.day) {
      const key = run.day.slice(0, 7);
      const group = groups.get(key);
      if (group) group.push(run);
      else groups.set(key, [run]);
    }
  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, rows]) => ({ month, ...summarizeRuns(rows) }));
}
export function shoeComparison(runs: AnalyticsRun[]) {
  const groups = new Map<string, AnalyticsRun[]>();
  for (const run of runs)
    if (run.shoe) {
      const group = groups.get(run.shoe);
      if (group) group.push(run);
      else groups.set(run.shoe, [run]);
    }
  return Array.from(groups.entries())
    .map(([shoe, rows]) => ({ shoe, ...summarizeRuns(rows) }))
    .sort(
      (a, b) =>
        (b.distance ?? -1) - (a.distance ?? -1) || a.shoe.localeCompare(b.shoe)
    );
}
export function distribution(
  runs: AnalyticsRun[],
  key: "pace" | "distance" | "heartRate"
) {
  return (
    key === "pace"
      ? PACE_BINS
      : key === "heartRate"
        ? HEART_RATE_BINS
        : DISTANCE_BINS
  ).map(bin => ({
    ...bin,
    count: runs.filter(run => inBin(run.metrics[key], bin)).length,
  }));
}
