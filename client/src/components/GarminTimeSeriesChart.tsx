import { useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Gauge,
  HeartPulse,
  Mountain,
  RotateCcw,
  SlidersHorizontal,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  Brush,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  type TooltipProps,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GarminRouteAnalysis from "@/components/GarminRouteAnalysis";
import {
  buildDisplayPoints,
  clampElapsedRange,
  formatElapsed,
  formatMetricValue,
  fullElapsedRange,
  getMetricValue,
  normalizeTimeSeries,
  pointsInElapsedRange,
  rawMetricDomain,
  summarizeMetrics,
  type ChartAxis,
  type ChartMetric,
  type DisplayPoint,
  type ElapsedRange,
} from "@/lib/garminChartAnalysis";
import { cn } from "@/lib/utils";
import { useRunningMotion } from "@/hooks/useRunningMotion";

export interface GarminTimeSeriesChartProps {
  timeSeries: Array<Record<string, unknown>>;
  runLabel?: string;
  className?: string;
}

type MetricOption = {
  key: ChartMetric;
  zh: string;
  en: string;
  unit: string;
  color: string;
  activeClassName: string;
  Icon: LucideIcon;
};
const METRIC_OPTIONS: readonly MetricOption[] = [
  {
    key: "pace",
    zh: "配速",
    en: "Pace",
    unit: "min/km",
    color: "#0284c7",
    activeClassName: "border-sky-600 bg-sky-600 text-white hover:bg-sky-700",
    Icon: Activity,
  },
  {
    key: "heartRate",
    zh: "心率",
    en: "Heart rate",
    unit: "bpm",
    color: "#e11d48",
    activeClassName: "border-rose-600 bg-rose-600 text-white hover:bg-rose-700",
    Icon: HeartPulse,
  },
  {
    key: "cadence",
    zh: "步頻",
    en: "Cadence",
    unit: "spm",
    color: "#7c3aed",
    activeClassName:
      "border-violet-600 bg-violet-600 text-white hover:bg-violet-700",
    Icon: Gauge,
  },
  {
    key: "power",
    zh: "功率",
    en: "Power",
    unit: "W",
    color: "#b45309",
    activeClassName:
      "border-amber-700 bg-amber-700 text-white hover:bg-amber-800",
    Icon: Zap,
  },
  {
    key: "altitude",
    zh: "海拔",
    en: "Altitude",
    unit: "m",
    color: "#0f766e",
    activeClassName: "border-teal-700 bg-teal-700 text-white hover:bg-teal-800",
    Icon: Mountain,
  },
];

function formatTimestamp(
  timestamp: string | undefined,
  isZh: boolean
): string | undefined {
  if (!timestamp) return undefined;
  // Only timezone-qualified instants are rendered; ambiguous strings must not
  // silently use the browser's local timezone or masquerade as Hong Kong time.
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)) return undefined;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleTimeString(isZh ? "zh-HK" : "en-GB", {
    timeZone: "Asia/Hong_Kong",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
}

function TooltipRow({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-5 py-0.5">
      <span className="text-muted-foreground">{label}</span>
      <span
        className="font-semibold tabular-nums"
        style={color ? { color } : undefined}
      >
        {value}
      </span>
    </div>
  );
}

type GarminChartTooltipProps = Pick<
  TooltipProps<number, string>,
  "active" | "payload"
> & {
  metrics: readonly MetricOption[];
  isZh: boolean;
};
function GarminChartTooltip({
  active,
  payload,
  metrics,
  isZh,
}: GarminChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload.find(entry => entry.payload && !entry.payload.gapMarker)
    ?.payload as DisplayPoint | undefined;
  if (!point || !Number.isFinite(point.elapsedSec)) return null;
  const timestamp = formatTimestamp(point.timestamp, isZh);
  return (
    <div className="min-w-52 rounded-2xl border border-border bg-popover/95 p-3 text-xs text-popover-foreground shadow-lg backdrop-blur">
      <p className="mb-2 border-b border-border pb-2 font-bold">
        {isZh ? "已過時間" : "Elapsed"} {formatElapsed(point.elapsedSec)}
      </p>
      {timestamp && (
        <TooltipRow
          label={isZh ? "香港記錄時間" : "Recorded · Hong Kong"}
          value={timestamp}
        />
      )}
      <TooltipRow
        label={isZh ? "實測距離" : "Measured distance"}
        value={
          point.distanceKm === null ? "—" : `${point.distanceKm.toFixed(3)} km`
        }
      />
      {metrics.map(option => (
        <TooltipRow
          key={option.key}
          label={isZh ? option.zh : option.en}
          value={formatMetricValue(
            option.key,
            getMetricValue(point, option.key)
          )}
          color={option.color}
        />
      ))}
      <p className="mt-2 border-t border-border pt-2 text-[10px] text-muted-foreground">
        {isZh ? "原始單位；— 表示未有讀數" : "Raw units; — means no reading"}
      </p>
    </div>
  );
}

/** Native numeric controls provide an exact keyboard/touch alternative to Brush. */
function RangeNumberInput({
  id,
  label,
  value,
  min,
  max,
  onChange,
  describedBy,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  describedBy: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <label
      htmlFor={id}
      className="min-w-0 flex-1 text-xs font-medium text-muted-foreground"
    >
      {label}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step="any"
        value={draft}
        aria-describedby={describedBy}
        className="mt-1.5 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold tabular-nums text-foreground outline-none focus-visible:border-teal-600 focus-visible:ring-2 focus-visible:ring-teal-600/30"
        onChange={event => {
          const next = event.target.value;
          setDraft(next);
          if (next.trim() && Number.isFinite(Number(next)))
            onChange(Number(next));
        }}
        onBlur={() => setDraft(String(value))}
      />
    </label>
  );
}

export default function GarminTimeSeriesChart({
  timeSeries,
  runLabel,
  className,
}: GarminTimeSeriesChartProps) {
  const { i18n } = useTranslation();
  // The actual application language is `zh`; also support regional variants.
  const isZh = (i18n.resolvedLanguage ?? i18n.language ?? "zh")
    .toLowerCase()
    .startsWith("zh");
  const text = (zh: string, en: string) => (isZh ? zh : en);
  const id = useId();
  const [selectedMetrics, setSelectedMetrics] = useState<ChartMetric[]>([
    "pace",
    "heartRate",
  ]);
  const [requestedAxis, setRequestedAxis] = useState<ChartAxis>("time");
  const [selection, setSelection] = useState<ElapsedRange | null>(null);
  const normalizedPoints = useMemo(
    () => normalizeTimeSeries(timeSeries),
    [timeSeries]
  );
  const fullRange = useMemo(
    () => fullElapsedRange(normalizedPoints),
    [normalizedPoints]
  );
  const fullSummary = useMemo(
    () => summarizeMetrics(normalizedPoints),
    [normalizedPoints]
  );
  const distancePointCount = useMemo(
    () => normalizedPoints.filter(point => point.distanceKm !== null).length,
    [normalizedPoints]
  );
  const axis: ChartAxis =
    requestedAxis === "distance" && distancePointCount > 0
      ? "distance"
      : "time";
  const range = selection ? clampElapsedRange(selection, fullRange) : fullRange;
  const chartMotionRef = useRunningMotion<HTMLElement>(
    JSON.stringify([selectedMetrics, requestedAxis, range[0], range[1]]),
    { selector: '[data-running-motion="chart"]', source: timeSeries }
  );
  const selectedOptions = METRIC_OPTIONS.filter(option =>
    selectedMetrics.includes(option.key)
  );
  const normalizedMode = selectedMetrics.length >= 3;
  // ALL full-resolution raw samples feed segment statistics, including those
  // excluded from distance display. Display sampling never feeds analysis.
  const segmentPoints = useMemo(
    () => pointsInElapsedRange(normalizedPoints, range),
    [normalizedPoints, range[0], range[1]]
  );
  const segmentSummary = useMemo(
    () => summarizeMetrics(segmentPoints),
    [segmentPoints]
  );
  const chartData = useMemo(
    () =>
      buildDisplayPoints(
        segmentPoints,
        axis,
        selectedMetrics,
        fullSummary,
        normalizedMode
      ),
    [segmentPoints, axis, selectedMetrics, fullSummary, normalizedMode]
  );
  const overviewData = useMemo(
    () =>
      buildDisplayPoints(
        normalizedPoints,
        axis,
        selectedMetrics,
        fullSummary,
        normalizedMode
      ),
    [normalizedPoints, axis, selectedMetrics, fullSummary, normalizedMode]
  );
  const measuredDisplayCount = chartData.filter(
    point => !point.gapMarker
  ).length;
  const excludedDistanceCount =
    axis === "distance"
      ? segmentPoints.filter(point => point.distanceKm === null).length
      : 0;
  const gapMarkerCount = chartData.length - measuredDisplayCount;
  const metricEndpoints = useMemo(
    () =>
      Object.fromEntries(
        selectedMetrics.map(metric => {
          const valid = chartData.filter(
            point => !point.gapMarker && getMetricValue(point, metric) !== null
          );
          return [metric, [valid[0], valid[valid.length - 1]]];
        })
      ) as Partial<Record<ChartMetric, Array<DisplayPoint | undefined>>>,
    [chartData, selectedMetrics]
  );
  const hasMetricData = selectedMetrics.some(
    metric => metricEndpoints[metric]?.[0] !== undefined
  );
  const rangeIsFull = range[0] === fullRange[0] && range[1] === fullRange[1];

  useEffect(() => setSelection(null), [timeSeries]);

  const firstAfterStart = overviewData.findIndex(
    point => point.elapsedSec >= range[0]
  );
  const brushStartIndex =
    range[0] <= fullRange[0]
      ? 0
      : firstAfterStart >= 0
        ? firstAfterStart
        : Math.max(0, overviewData.length - 1);
  let brushEndIndex = overviewData.length - 1;
  if (range[1] < fullRange[1]) {
    const nextIndex = overviewData.findIndex(
      point => point.elapsedSec > range[1]
    );
    if (nextIndex >= 0)
      brushEndIndex = Math.max(brushStartIndex, nextIndex - 1);
  }
  const updateBrush = ({
    startIndex,
    endIndex,
  }: {
    startIndex?: number;
    endIndex?: number;
  }) => {
    if (
      startIndex === undefined ||
      endIndex === undefined ||
      !overviewData[startIndex] ||
      !overviewData[endIndex]
    )
      return;
    setSelection(
      clampElapsedRange(
        [
          startIndex === 0 ? fullRange[0] : overviewData[startIndex].elapsedSec,
          endIndex === overviewData.length - 1
            ? fullRange[1]
            : overviewData[endIndex].elapsedSec,
        ],
        fullRange
      )
    );
  };
  const metricName = (option: MetricOption) => (isZh ? option.zh : option.en);
  const axisName =
    axis === "distance"
      ? text("距離（km）", "Distance (km)")
      : text("經過時間（mm:ss）", "Elapsed time (mm:ss)");
  const axisTick = (value: number) =>
    axis === "distance" ? `${value.toFixed(2)} km` : formatElapsed(value);
  const renderMetricDot = (
    props: { cx?: number; cy?: number; index?: number; payload?: DisplayPoint },
    option: MetricOption
  ) => {
    const { cx, cy, payload: point, index } = props;
    if (
      !point ||
      point.gapMarker ||
      getMetricValue(point, option.key) === null ||
      !Number.isFinite(cx) ||
      !Number.isFinite(cy)
    )
      return <g />;
    const endpoint = metricEndpoints[option.key]?.includes(point);
    const isolated =
      index !== undefined &&
      (index === 0 || chartData[index - 1].plot[option.key] === null) &&
      (index === chartData.length - 1 ||
        chartData[index + 1].plot[option.key] === null);
    return endpoint || isolated ? (
      <circle
        cx={cx}
        cy={cy}
        r={isolated ? 3.5 : 2.5}
        fill={option.color}
        stroke="var(--card)"
        strokeWidth={1.5}
      />
    ) : (
      <g />
    );
  };

  return (
    <section
      ref={chartMotionRef}
      data-testid="garmin-time-series-studio"
      className={cn(
        "overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-sm",
        className
      )}
    >
      <header className="border-b border-border bg-gradient-to-br from-slate-500/10 via-transparent to-teal-500/10 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-teal-300">
              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">
                {text("Garmin 跑步時間序列", "Garmin · Run studio")}
              </p>
              <h3 className="mt-1 truncate text-base font-bold">
                {runLabel
                  ? `${runLabel} · ${text("跑步曲線", "Run curves")}`
                  : text("單次跑步數據曲線", "Single-run data curves")}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {text(
                  "疊加指標、切換座標軸，直接在圖中選取區間。資料來源：已核對的 Garmin 原始檔。",
                  "Overlay metrics, switch axes and select a segment in the chart. Source: reviewed Garmin raw file."
                )}
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="w-fit shrink-0 rounded-full border-teal-500/25 bg-teal-500/5 text-teal-800 dark:text-teal-200"
          >
            {timeSeries.length.toLocaleString()}{" "}
            {text("筆原始樣本", "raw samples")}
          </Badge>
        </div>
      </header>

      <div className="p-4 sm:p-5">
        {!normalizedPoints.length ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
            <Activity
              className="mb-3 h-8 w-8 text-muted-foreground/70"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold">
              {text("暫無可顯示的時間序列資料", "No usable time-series data")}
            </p>
            <p className="mt-1 max-w-md text-xs leading-5 text-muted-foreground">
              {text(
                "請確認原始 FIT／CSV／GPX／TCX 包含有效 elapsedSec（經過秒數）欄位。",
                "Check that the original FIT/CSV/GPX/TCX contains a valid elapsedSec field."
              )}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div
                role="group"
                aria-label={text(
                  "選擇要疊加的跑步指標",
                  "Select overlaid running metrics"
                )}
                className="flex flex-wrap gap-2"
              >
                {METRIC_OPTIONS.map(option => {
                  const selected = selectedMetrics.includes(option.key);
                  const Icon = option.Icon;
                  return (
                    <Button
                      key={option.key}
                      data-testid={`garmin-toggle-${option.key}`}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={selected}
                      aria-label={`${text("疊加", "Overlay")} ${metricName(option)}`}
                      title={
                        !fullSummary[option.key].count
                          ? text(
                              "原始檔未有此指標讀數",
                              "No readings for this metric in the source"
                            )
                          : undefined
                      }
                      className={cn(
                        "h-10 rounded-full px-3 text-xs transition-colors active:scale-[0.97]",
                        selected
                          ? option.activeClassName
                          : "border-border bg-card text-muted-foreground hover:bg-muted"
                      )}
                      onClick={() =>
                        setSelectedMetrics(current =>
                          current.includes(option.key)
                            ? current.filter(metric => metric !== option.key)
                            : [...current, option.key]
                        )
                      }
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {metricName(option)}
                      {!fullSummary[option.key].count && (
                        <span aria-hidden="true">—</span>
                      )}
                    </Button>
                  );
                })}
              </div>
              <div
                role="group"
                aria-label={text(
                  "選擇圖表橫軸",
                  "Choose chart horizontal axis"
                )}
                className="flex w-fit shrink-0 rounded-full border border-border bg-muted/40 p-1"
              >
                {(["time", "distance"] as const).map(option => (
                  <Button
                    key={option}
                    data-testid={`garmin-axis-${option}`}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={axis === option}
                    aria-label={
                      option === "time"
                        ? text("以時間作橫軸", "Use time axis")
                        : text("以距離作橫軸", "Use distance axis")
                    }
                    disabled={option === "distance" && !distancePointCount}
                    className={cn(
                      "h-8 rounded-full px-3 text-xs",
                      axis === option &&
                        "bg-slate-900 text-white hover:bg-slate-800 hover:text-white"
                    )}
                    onClick={() => setRequestedAxis(option)}
                  >
                    {option === "time"
                      ? text("時間", "Time")
                      : text("距離", "Distance")}
                  </Button>
                ))}
              </div>
            </div>

            <div
              id={`${id}-mode`}
              className="mt-4 rounded-2xl border border-border bg-muted/25 px-3 py-3 text-xs leading-5"
            >
              <p className="font-semibold">
                {normalizedMode
                  ? text(
                      "0–100 標準化疊圖 · 各指標獨立範圍",
                      "0–100 normalized overlay · independent metric ranges"
                    )
                  : text(
                      "原始單位疊圖 · 獨立標示 Y 軸",
                      "Raw-unit overlay · independently labeled Y axes"
                    )}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {normalizedMode
                  ? text(
                      "以全程各指標最小值＝0、最大值＝100（固定值＝50）；範圍縮放不是表現排名，配速亦不反轉。提示及統計保留原始單位。",
                      "Each metric uses its full-run minimum = 0 and maximum = 100 (constant = 50). Range scaling is not a performance ranking; pace is not reversed. Tooltips and statistics retain raw units."
                    )
                  : text(
                      "最多兩項指標使用各自原始刻度；只有原始配速軸反轉，越靠上代表秒／公里越少。",
                      "Up to two metrics use separate raw scales. Only the raw pace axis is reversed: higher means fewer seconds per kilometre."
                    )}
              </p>
              {normalizedMode && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {selectedOptions.map(option => (
                    <span key={option.key}>
                      <span
                        className="font-semibold"
                        style={{ color: option.color }}
                      >
                        {metricName(option)}
                      </span>{" "}
                      {fullSummary[option.key].count
                        ? `${formatMetricValue(option.key, fullSummary[option.key].min)} → ${formatMetricValue(option.key, fullSummary[option.key].max)}`
                        : "—"}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div
              className="mt-4 rounded-2xl border border-border bg-card p-2 sm:p-3"
              role="group"
              aria-label={`${text("跑步指標圖表", "Running metrics chart")} · ${selectedOptions.map(metricName).join(", ")} · ${axisName}`}
              aria-describedby={`${id}-mode ${id}-coverage`}
            >
              <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] text-muted-foreground">
                <span>
                  {text("橫軸", "X axis")}: {axisName}
                </span>
                {selectedOptions.map((option, index) => (
                  <span key={option.key} style={{ color: option.color }}>
                    {normalizedMode
                      ? metricName(option)
                      : `${index === 0 ? text("左軸", "Left axis") : text("右軸", "Right axis")}: ${metricName(option)} (${option.unit})`}
                  </span>
                ))}
              </div>
              <div
                data-running-motion="chart"
                data-testid="garmin-time-series-plot"
              >
                {selectedMetrics.length &&
                hasMetricData &&
                measuredDisplayCount ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <ComposedChart
                      data={chartData}
                      accessibilityLayer
                      margin={{ top: 18, right: 8, left: 8, bottom: 10 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        strokeDasharray="3 5"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="axisValue"
                        type="number"
                        domain={["dataMin", "dataMax"]}
                        tickFormatter={axisTick}
                        minTickGap={38}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        dy={5}
                      />
                      {normalizedMode ? (
                        <YAxis
                          yAxisId="normalized"
                          type="number"
                          domain={[0, 100]}
                          ticks={[0, 25, 50, 75, 100]}
                          width={44}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                          label={{
                            value: text("標準化 0–100", "Normalized 0–100"),
                            angle: -90,
                            position: "insideLeft",
                            fontSize: 10,
                            fill: "var(--muted-foreground)",
                          }}
                        />
                      ) : (
                        selectedOptions.map((option, index) => (
                          <YAxis
                            key={option.key}
                            yAxisId={option.key}
                            type="number"
                            orientation={index === 0 ? "left" : "right"}
                            domain={rawMetricDomain(
                              option.key,
                              fullSummary[option.key]
                            )}
                            reversed={option.key === "pace"}
                            tickFormatter={(value: number) =>
                              option.key === "pace"
                                ? formatElapsed(value)
                                : `${Math.round(value)}`
                            }
                            width={option.key === "pace" ? 65 : 58}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: option.color, fontSize: 10 }}
                            label={{
                              value: `${metricName(option)} (${option.unit})`,
                              angle: index === 0 ? -90 : 90,
                              position:
                                index === 0 ? "insideLeft" : "insideRight",
                              fontSize: 10,
                              fill: option.color,
                            }}
                          />
                        ))
                      )}
                      <Tooltip<number, string>
                        content={
                          <GarminChartTooltip
                            metrics={selectedOptions}
                            isZh={isZh}
                          />
                        }
                        filterNull={false}
                        cursor={{
                          stroke: "var(--muted-foreground)",
                          strokeDasharray: "4 4",
                        }}
                        isAnimationActive={false}
                      />
                      {selectedOptions.map(option => (
                        <Line
                          key={option.key}
                          type="linear"
                          dataKey={`plot.${option.key}`}
                          yAxisId={normalizedMode ? "normalized" : option.key}
                          name={metricName(option)}
                          stroke={option.color}
                          strokeWidth={2.2}
                          dot={(props: {
                            cx?: number;
                            cy?: number;
                            index?: number;
                            payload?: DisplayPoint;
                          }) => renderMetricDot(props, option)}
                          activeDot={{
                            r: 4,
                            fill: option.color,
                            stroke: "var(--card)",
                            strokeWidth: 2,
                          }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                      ))}
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex min-h-60 items-center justify-center p-5 text-center text-sm text-muted-foreground">
                    {!selectedMetrics.length
                      ? text(
                          "選擇一項或多項指標開始比較。",
                          "Select one or more metrics to compare."
                        )
                      : text(
                          "所選區間未有可繪製的指標讀數；可切換指標、時間軸或重設範圍。",
                          "No plottable readings in this segment. Switch metrics, use time or reset the range."
                        )}
                  </div>
                )}
              </div>

              <div
                data-testid="garmin-time-series-brush"
                className="mt-1 border-t border-border pt-3"
                role="group"
                aria-label={text(
                  "在圖中拖動選取範圍",
                  "Drag to select the chart range"
                )}
              >
                <p className="px-1 text-[11px] font-semibold text-muted-foreground">
                  {text(
                    "拖動兩端或中間區塊以篩選 · 下方可輸入精確秒數",
                    "Drag either end or the middle to filter · enter exact seconds below"
                  )}
                </p>
                {overviewData.length > 1 && (
                  <ResponsiveContainer width="100%" height={66}>
                    {/* Separate navigator avoids Recharts slicing the already-filtered main data. */}
                    <ComposedChart
                      data={overviewData}
                      margin={{ top: 7, right: 12, left: 12, bottom: 2 }}
                    >
                      <Brush
                        dataKey="axisValue"
                        height={34}
                        travellerWidth={12}
                        stroke="#0f766e"
                        fill="var(--card)"
                        startIndex={brushStartIndex}
                        endIndex={brushEndIndex}
                        gap={1}
                        tickFormatter={axisTick}
                        ariaLabel={text(
                          "選取跑步區間；也可使用下方秒數輸入",
                          "Select run segment; exact second inputs are also available below"
                        )}
                        onChange={updateBrush}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-teal-600/20 bg-teal-500/5 p-3 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <RangeNumberInput
                  id={`${id}-start`}
                  label={text("開始秒數（包含）", "Start seconds (inclusive)")}
                  value={range[0]}
                  min={fullRange[0]}
                  max={range[1]}
                  describedBy={`${id}-range-help`}
                  onChange={value =>
                    setSelection([
                      Math.max(fullRange[0], Math.min(range[1], value)),
                      range[1],
                    ])
                  }
                />
                <RangeNumberInput
                  id={`${id}-end`}
                  label={text("結束秒數（包含）", "End seconds (inclusive)")}
                  value={range[1]}
                  min={range[0]}
                  max={fullRange[1]}
                  describedBy={`${id}-range-help`}
                  onChange={value =>
                    setSelection([
                      range[0],
                      Math.min(fullRange[1], Math.max(range[0], value)),
                    ])
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 shrink-0 rounded-xl bg-card"
                  data-testid="garmin-range-reset"
                  disabled={rangeIsFull}
                  onClick={() => setSelection(null)}
                  aria-label={text(
                    "重設至完整跑步範圍",
                    "Reset to full run range"
                  )}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {text("重設範圍", "Reset range")}
                </Button>
              </div>
              <p
                id={`${id}-range-help`}
                className="mt-2 text-[11px] leading-5 text-muted-foreground"
              >
                {text(
                  "區間以經過秒數儲存，切換時間／距離軸不會改變；兩端樣本均包含。",
                  "Selection is stored in elapsed seconds and survives axis changes; both endpoints are included."
                )}
              </p>
            </div>

            <div
              className="mt-4"
              data-testid="garmin-segment-stats"
              data-range-start={range[0]}
              data-range-end={range[1]}
              aria-live="polite"
              aria-atomic="true"
            >
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-sm font-bold">
                  {text("區間統計", "Segment statistics")}{" "}
                  <span className="ml-1 text-xs font-medium tabular-nums text-muted-foreground">
                    {formatElapsed(range[0])}–{formatElapsed(range[1])}
                  </span>
                </h4>
                <span className="text-xs text-muted-foreground">
                  {segmentPoints.length.toLocaleString()}{" "}
                  {text("筆完整原始樣本", "full-resolution raw samples")}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {selectedOptions.map(option => {
                  const summary = segmentSummary[option.key];
                  return (
                    <div
                      key={option.key}
                      data-metric-summary={option.key}
                      className="rounded-2xl border border-border bg-muted/20 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="text-xs font-bold"
                          style={{ color: option.color }}
                        >
                          {metricName(option)}
                        </p>
                        <span className="text-[10px] text-muted-foreground">
                          {summary.count.toLocaleString()}{" "}
                          {text("筆有效讀數", "valid readings")}
                        </span>
                      </div>
                      <p className="mt-2 text-lg font-bold tabular-nums">
                        {formatMetricValue(option.key, summary.mean)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {text("算術樣本平均", "Arithmetic sample mean")}
                      </p>
                      <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-[11px] tabular-nums text-muted-foreground">
                        <span>
                          {text("最小", "Min")}{" "}
                          {formatMetricValue(
                            option.key,
                            summary.count ? summary.min : null
                          )}
                        </span>
                        <span>
                          {text("最大", "Max")}{" "}
                          {formatMetricValue(
                            option.key,
                            summary.count ? summary.max : null
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                {text(
                  "統計使用所選秒數內全部有效原始讀數，不使用顯示抽樣；平均為算術樣本平均，並非時間加權平均或活動整體配速。",
                  "Statistics use every valid raw reading within the selected seconds, not sampled display points. Means are arithmetic sample means, not time-weighted means or overall activity pace."
                )}
              </p>
            </div>

            <div
              id={`${id}-coverage`}
              className="mt-4 space-y-1 border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground"
            >
              <p>
                {text("繪圖", "Plot")}: {measuredDisplayCount.toLocaleString()}{" "}
                / {segmentPoints.length.toLocaleString()}{" "}
                {text("筆區間樣本", "segment samples")}
                {gapMarkerCount
                  ? ` · ${gapMarkerCount} ${text("個非量測斷點", "non-measurement gap markers")}`
                  : ""}{" "}
                ·{" "}
                {text(
                  "最多 720 個顯示點（包括斷點），保留可繪製指標的首尾讀數。",
                  "At most 720 display points (including gaps); first and last plottable readings are retained."
                )}
              </p>
              <p>
                {text(
                  "缺失讀數不設為零、不跨缺口連線；密集缺口採保守斷線，抽樣不更改原始資料。",
                  "Missing readings are not zero or connected across gaps; dense gaps break lines conservatively. Sampling never changes raw data."
                )}
              </p>
              {axis === "distance" && (
                <p>
                  {text(
                    "距離軸只繪製有實測距離的樣本；此區間排除",
                    "Distance plots only measured distances; excluded in this segment:"
                  )}{" "}
                  {excludedDistanceCount.toLocaleString()}{" "}
                  {text(
                    "筆未量測距離樣本（全程",
                    "unmeasured-distance samples (full run:"
                  )}{" "}
                  {(
                    normalizedPoints.length - distancePointCount
                  ).toLocaleString()}
                  {text(
                    "筆）。這些樣本仍包含在區間統計。",
                    "). These samples remain in segment statistics."
                  )}
                </p>
              )}
              {!distancePointCount && (
                <p>
                  {text(
                    "原始資料未有實測距離，預設並保留時間軸。",
                    "No measured distances in the source; time is the default and available axis."
                  )}
                </p>
              )}
              {normalizedPoints.length !== timeSeries.length && (
                <p>
                  {timeSeries.length - normalizedPoints.length}{" "}
                  {text(
                    "筆未有有效 elapsedSec，僅不納入圖表與區間統計；原始來源及路線資料保持完整。",
                    "samples have no valid elapsedSec and are excluded only from chart statistics; original source and route data stay complete."
                  )}
                </p>
              )}
            </div>
          </>
        )}

        {/* Route analysis ALWAYS receives the original full props, never a selection. */}
        <GarminRouteAnalysis timeSeries={timeSeries} className="mt-5" />
      </div>
    </section>
  );
}
