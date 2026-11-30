export const MAX_DISPLAY_POINTS = 720;
export const CHART_METRICS = [
  "pace",
  "heartRate",
  "cadence",
  "power",
  "altitude",
] as const;
export type ChartMetric = (typeof CHART_METRICS)[number];
export type ChartAxis = "time" | "distance";
export type ElapsedRange = readonly [number, number];

export type GarminTimePoint = {
  elapsedSec: number;
  timestamp?: string;
  distanceKm: number | null;
  paceSecPerKm: number | null;
  heartRate: number | null;
  cadence: number | null;
  power: number | null;
  altitudeM: number | null;
};
export type MetricRange = { min: number; max: number; count: number };
export type MetricSummary = MetricRange & { mean: number | null };
export type DisplayPoint = GarminTimePoint & {
  axisValue: number;
  gapMarker: boolean;
  sourceIndex: number;
  plot: Record<ChartMetric, number | null>;
};

function finite(value: unknown): number | null {
  if (typeof value !== "number" && !(typeof value === "string" && value.trim()))
    return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function nonNegative(value: unknown): number | null {
  const parsed = finite(value);
  return parsed !== null && parsed >= 0 ? parsed : null;
}
function positive(value: unknown): number | null {
  const parsed = finite(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

/** A separate, stable chronological view; never edits or discards the source props. */
export function normalizeTimeSeries(
  timeSeries: Array<Record<string, unknown>>
): GarminTimePoint[] {
  return timeSeries
    .flatMap(sample => {
      const elapsedSec = nonNegative(sample.elapsedSec);
      if (elapsedSec === null) return [];
      return [
        {
          elapsedSec,
          timestamp:
            typeof sample.timestamp === "string" && sample.timestamp.trim()
              ? sample.timestamp.trim()
              : undefined,
          distanceKm: nonNegative(sample.distanceKm),
          paceSecPerKm: positive(sample.paceSecPerKm),
          heartRate: positive(sample.heartRate),
          // Zero cadence/power are real readings (e.g. stopped); absence is null.
          cadence: nonNegative(sample.cadence),
          power: nonNegative(sample.power),
          altitudeM: finite(sample.altitudeM),
        },
      ];
    })
    .sort((a, b) => a.elapsedSec - b.elapsedSec);
}

export function getMetricValue(
  point: GarminTimePoint,
  metric: ChartMetric
): number | null {
  if (metric === "pace") return point.paceSecPerKm;
  if (metric === "altitude") return point.altitudeM;
  return point[metric];
}

export function fullElapsedRange(points: GarminTimePoint[]): ElapsedRange {
  return points.length
    ? [points[0].elapsedSec, points[points.length - 1].elapsedSec]
    : [0, 0];
}

/** Inclusive elapsed bounds, including duplicate timestamps and unmeasured distances. */
export function pointsInElapsedRange(
  points: GarminTimePoint[],
  range: ElapsedRange
): GarminTimePoint[] {
  const start = Math.min(...range);
  const end = Math.max(...range);
  return points.filter(
    point => point.elapsedSec >= start && point.elapsedSec <= end
  );
}

export function clampElapsedRange(
  range: ElapsedRange,
  full: ElapsedRange
): ElapsedRange {
  const start = Math.max(full[0], Math.min(full[1], Math.min(...range)));
  const end = Math.max(
    start,
    Math.max(full[0], Math.min(full[1], Math.max(...range)))
  );
  return [start, end];
}

export function summarizeMetrics(
  points: GarminTimePoint[]
): Record<ChartMetric, MetricSummary> {
  return Object.fromEntries(
    CHART_METRICS.map(metric => {
      let count = 0;
      let mean = 0;
      let min = Infinity;
      let max = -Infinity;
      for (const point of points) {
        const value = getMetricValue(point, metric);
        if (value === null) continue;
        count += 1;
        // Incremental arithmetic sample mean; no time weighting or pace-from-distance claim.
        mean += (value - mean) / count;
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      return [
        metric,
        {
          count,
          min: count ? min : 0,
          max: count ? max : 0,
          mean: count ? mean : null,
        },
      ];
    })
  ) as Record<ChartMetric, MetricSummary>;
}

/** Numeric range position only, NOT a performance score; pace is not inverted here. */
export function normalizeOverlayValue(
  value: number | null,
  range: MetricRange
): number | null {
  if (value === null || !range.count) return null;
  if (range.max === range.min) return 50;
  return Math.max(
    0,
    Math.min(100, ((value - range.min) / (range.max - range.min)) * 100)
  );
}

export function rawMetricDomain(
  metric: ChartMetric,
  range: MetricRange
): [number, number] {
  if (!range.count) return [0, 1];
  const padding = Math.max(
    (range.max - range.min) * 0.06,
    Math.abs(range.max) * 0.01,
    1
  );
  const min = range.min - padding;
  return [metric === "altitude" ? min : Math.max(0, min), range.max + padding];
}

function selectedIndexes(points: GarminTimePoint[], limit: number): number[] {
  const protectedIndexes = new Set<number>([0, points.length - 1]);
  for (const metric of CHART_METRICS) {
    const first = points.findIndex(
      point => getMetricValue(point, metric) !== null
    );
    if (first < 0) continue;
    protectedIndexes.add(first);
    for (let last = points.length - 1; last >= first; last -= 1) {
      if (getMetricValue(points[last], metric) !== null) {
        protectedIndexes.add(last);
        break;
      }
    }
  }
  const selected = new Set(protectedIndexes);
  const slots = Math.max(0, limit - selected.size);
  // Mid-bucket indices avoid colliding with already protected endpoints.
  for (let slot = 0; slot < slots; slot += 1) {
    selected.add(Math.floor(((slot + 0.5) / slots) * points.length));
  }
  // Fill collisions without exceeding the strict display budget.
  if (selected.size < limit) {
    for (
      let index = 0;
      index < points.length && selected.size < limit;
      index += 1
    )
      selected.add(index);
  }
  return Array.from(selected).sort((a, b) => a - b);
}

/**
 * At most 720 rows, protecting every metric's first/last measured endpoint.
 * Null rows are never treated as zero. When a missing reading (or unmeasured
 * distance) was skipped, insert an explicit all-null, non-measurement break.
 * In very dense gap patterns we conservatively break all overlaid lines rather
 * than invent values for unaffected metrics. Raw endpoint values stay intact.
 */
export function buildDisplayPoints(
  points: GarminTimePoint[],
  axis: ChartAxis,
  metrics: readonly ChartMetric[],
  ranges: Record<ChartMetric, MetricRange>,
  normalized: boolean
): DisplayPoint[] {
  const eligible = points.flatMap((point, sourceIndex) =>
    axis === "distance" && point.distanceKm === null
      ? []
      : [{ point, sourceIndex }]
  );
  if (!eligible.length) return [];
  // Prefix counts make gap detection linear even for a large FIT source.
  const gaps = metrics.map(metric => {
    const prefix = [0];
    points.forEach(point =>
      prefix.push(
        prefix[prefix.length - 1] +
          (getMetricValue(point, metric) === null ||
          (axis === "distance" && point.distanceKm === null)
            ? 1
            : 0)
      )
    );
    return prefix;
  });
  const makePoint = ({
    point,
    sourceIndex,
  }: (typeof eligible)[number]): DisplayPoint => ({
    ...point,
    sourceIndex,
    axisValue: axis === "distance" ? point.distanceKm! : point.elapsedSec,
    gapMarker: false,
    plot: Object.fromEntries(
      CHART_METRICS.map(metric => [
        metric,
        normalized
          ? normalizeOverlayValue(getMetricValue(point, metric), ranges[metric])
          : getMetricValue(point, metric),
      ])
    ) as DisplayPoint["plot"],
  });
  let budget = Math.min(MAX_DISPLAY_POINTS, eligible.length);
  while (true) {
    const indexes =
      eligible.length <= budget
        ? eligible.map((_, index) => index)
        : selectedIndexes(
            eligible.map(item => item.point),
            budget
          );
    const result: DisplayPoint[] = [];
    indexes.forEach((index, position) => {
      const item = eligible[index];
      const previous = position ? eligible[indexes[position - 1]] : undefined;
      if (previous && item.sourceIndex > previous.sourceIndex + 1) {
        const skippedGap = metrics.some(
          (metric, metricIndex) =>
            getMetricValue(previous.point, metric) !== null &&
            getMetricValue(item.point, metric) !== null &&
            gaps[metricIndex][item.sourceIndex] >
              gaps[metricIndex][previous.sourceIndex + 1]
        );
        if (skippedGap) {
          result.push({
            elapsedSec: (previous.point.elapsedSec + item.point.elapsedSec) / 2,
            axisValue:
              axis === "distance"
                ? (previous.point.distanceKm! + item.point.distanceKm!) / 2
                : (previous.point.elapsedSec + item.point.elapsedSec) / 2,
            distanceKm: null,
            paceSecPerKm: null,
            heartRate: null,
            cadence: null,
            power: null,
            altitudeM: null,
            sourceIndex: -1,
            gapMarker: true,
            plot: {
              pace: null,
              heartRate: null,
              cadence: null,
              power: null,
              altitude: null,
            },
          });
        }
      }
      result.push(makePoint(item));
    });
    if (result.length <= MAX_DISPLAY_POINTS) return result;
    budget = Math.max(12, budget - (result.length - MAX_DISPLAY_POINTS));
  }
}

/** Round total seconds first so 299.6 sec/km is 05:00, never 04:60. */
export function formatElapsed(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(rounded / 60)).padStart(2, "0")}:${String(rounded % 60).padStart(2, "0")}`;
}
export function formatMetricValue(
  metric: ChartMetric,
  value: number | null
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (metric === "pace") return `${formatElapsed(value)} /km`;
  if (metric === "heartRate") return `${Math.round(value)} bpm`;
  if (metric === "cadence") return `${Math.round(value)} spm`;
  if (metric === "power") return `${Math.round(value)} W`;
  return `${value.toFixed(1)} m`;
}
