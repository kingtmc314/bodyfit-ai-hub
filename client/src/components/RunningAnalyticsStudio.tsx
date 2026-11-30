import { useId, useMemo, useState, type ReactNode } from "react";
import { useRunningMotion } from "@/hooks/useRunningMotion";
import {
  Activity,
  ArrowUpRight,
  CalendarRange,
  Check,
  Filter,
  Layers3,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatHKDate, formatHKShortDate, todayHKString } from "@/lib/hkTime";
import {
  brushDateBounds,
  datePresetBounds,
  defaultRunFilters,
  distribution,
  DISTANCE_BINS,
  filterRuns,
  formatMetric,
  formatPaceSeconds,
  HEART_RATE_BINS,
  METRIC_INFO,
  metricRanges,
  monthlyDistance,
  normalizeRun,
  PACE_BINS,
  shoeComparison,
  summarizeRuns,
  TREND_METRICS,
  trendRows,
  type AnalyticsRun,
  type DatePreset,
  type MetricKey,
  type RunFilters,
  type TrendMetric,
} from "@/lib/runningAnalytics";

export interface RunningAnalyticsStudioProps {
  logs: Array<Record<string, unknown>>;
  isZh: boolean;
  isLoading?: boolean;
  error?: string;
  total?: number;
  onOpenRun: (id: number) => void;
  onShowRecords?: (rows: Array<Record<string, unknown>>) => void;
  /** Kept optional for parent compatibility. This studio uses recorded run-average HR,
   * not estimated time-in-zone or inferred max/resting-heart-rate thresholds. */
  restingHeartRate?: number;
  maximumHeartRate?: number;
}
const panelClass =
  "min-w-0 rounded-2xl border border-border/70 bg-card/90 p-4 text-card-foreground shadow-sm sm:p-5";
const controlClass =
  "h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-teal-500 focus:ring-2 focus:ring-teal-500/30 disabled:opacity-50";
const chipClass =
  "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";
const selectedChip =
  "border-teal-500/50 bg-teal-500/10 text-teal-800 dark:text-teal-200";
const idleChip =
  "border-border/80 bg-background/60 text-muted-foreground hover:border-teal-500/40 hover:text-foreground";
const tickStyle = { fontSize: 11, fill: "var(--muted-foreground)" };

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {title}
      </span>
      {children}
    </label>
  );
}
function ChartPanel({
  title,
  note,
  testId,
  children,
}: {
  title: string;
  note: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <section className={panelClass} data-testid={testId}>
      <h4 className="font-semibold tracking-tight">{title}</h4>
      <p className="mt-1 mb-4 text-xs leading-5 text-muted-foreground">
        {note}
      </p>
      {children}
    </section>
  );
}
function EmptyChart({ isZh }: { isZh: boolean }) {
  return (
    <div className="flex min-h-44 items-center justify-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
      {isZh
        ? "此組別沒有可用數據；可調整或重設篩選。"
        : "No usable data in this cohort. Adjust or reset filters."}
    </div>
  );
}

type TooltipEntry = {
  payload?: AnalyticsRun & Record<string, unknown>;
  color?: string;
};
function RunTooltip({
  active,
  payload,
  metrics,
  isZh,
  normalized,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  metrics: TrendMetric[];
  isZh: boolean;
  normalized: boolean;
}) {
  const run = payload?.[0]?.payload;
  if (!active || !run?.metrics) return null;
  return (
    <div className="max-w-[min(290px,80vw)] rounded-xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-xl">
      <p className="font-semibold">
        {run.day ? formatHKDate(run.day) : "—"} · #{run.id ?? "—"}
      </p>
      <p className="mt-1 text-muted-foreground">
        {[run.type, run.shoe].filter(Boolean).join(" · ")}
      </p>
      {metrics.map(key => (
        <p key={key} className="mt-2 flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: METRIC_INFO[key].color }}
            />
            {isZh ? METRIC_INFO[key].zh : METRIC_INFO[key].en}
          </span>
          <b className="tabular-nums">{formatMetric(run.metrics[key], key)}</b>
        </p>
      ))}
      <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
        {normalized
          ? isZh
            ? "線條為獨立 0–100 正規化；上方顯示原始單位。"
            : "Lines use independent 0–100 scales; values above are raw."
          : isZh
            ? "— 表示未有有效紀錄，並非 0。"
            : "— means missing/invalid, not zero."}
      </p>
      <p className="mt-1 text-[10px] text-muted-foreground">
        {isZh ? "點選數據點開啟跑步詳情" : "Select a point to open run details"}
      </p>
    </div>
  );
}

function datumOf(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || !value) return null;
  const object = value as Record<string, unknown>;
  return typeof object.payload === "object" && object.payload
    ? (object.payload as Record<string, unknown>)
    : object;
}

/** Presentational analytics only. All data comes from the parent's full-history loader.
 * Every chart and summary uses `selected`; Brush is only a navigator for the same
 * non-Brush cohort, so shrinking the range never re-indexes its own source. */
export default function RunningAnalyticsStudio({
  logs,
  isZh,
  isLoading = false,
  error,
  total,
  onOpenRun,
  onShowRecords,
}: RunningAnalyticsStudioProps) {
  const headingId = useId();
  const advancedId = useId();
  const t = (zh: string, en: string) => (isZh ? zh : en);
  const [filters, setFilters] = useState<RunFilters>(defaultRunFilters);
  const [metrics, setMetrics] = useState<TrendMetric[]>(["distance", "pace"]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [detailsRunId, setDetailsRunId] = useState("");
  const chartMotionRef = useRunningMotion<HTMLElement>(
    JSON.stringify({ filters, metrics }),
    { selector: '[data-running-motion="chart"]', source: logs }
  );
  const advancedMotionRef = useRunningMotion<HTMLDivElement>(advancedOpen);
  const today = todayHKString();
  const normalizedRuns = useMemo(() => logs.map(normalizeRun), [logs]);
  const selected = useMemo(
    () => filterRuns(normalizedRuns, filters, today),
    [normalizedRuns, filters, today]
  );
  const navigatorRuns = useMemo(
    () =>
      filterRuns(normalizedRuns, filters, today, true).filter(
        run => run.day !== null
      ),
    [normalizedRuns, filters, today]
  );
  const summary = useMemo(() => summarizeRuns(selected), [selected]);
  const months = useMemo(() => monthlyDistance(selected), [selected]);
  const shoes = useMemo(() => shoeComparison(selected), [selected]);
  const paceBins = useMemo(() => distribution(selected, "pace"), [selected]);
  const distanceBins = useMemo(
    () => distribution(selected, "distance"),
    [selected]
  );
  const hrBins = useMemo(() => distribution(selected, "heartRate"), [selected]);
  const normalized = metrics.length >= 3;
  const plottedRuns = useMemo(
    () =>
      trendRows(
        selected.filter(run => run.day !== null),
        metrics,
        normalized
      ),
    [selected, metrics, normalized]
  );
  const ranges = useMemo(
    () => metricRanges(selected, metrics),
    [selected, metrics]
  );
  const options = useMemo(
    () => ({
      type: Array.from(
        new Set(normalizedRuns.map(run => run.type).filter(Boolean))
      ).sort(),
      route: Array.from(
        new Set(normalizedRuns.map(run => run.route).filter(Boolean))
      ).sort(),
      shoe: Array.from(
        new Set(normalizedRuns.map(run => run.shoe).filter(Boolean))
      ).sort(),
    }),
    [normalizedRuns]
  );
  const declaredTotal =
    typeof total === "number" && Number.isFinite(total) && total >= 0
      ? total
      : null;
  const incomplete = declaredTotal !== null && logs.length < declaredTotal;
  const invalidDateCount = normalizedRuns.filter(
    run => run.day === null
  ).length;
  const update = (patch: Partial<RunFilters>) =>
    setFilters(current => ({ ...current, ...patch }));
  const reset = () => {
    setFilters(defaultRunFilters());
    setDetailsRunId("");
    setAdvancedOpen(false);
  };
  const toggleFilter = (
    key: "month" | "shoe" | "paceBin" | "distanceBin" | "heartRateBin",
    value: string
  ) =>
    setFilters(current => ({
      ...current,
      [key]: current[key] === value ? "" : value,
      brushFrom: "",
      brushTo: "",
    }));
  const changePreset = (preset: DatePreset) => {
    if (preset === "custom") setAdvancedOpen(true);
    const bounds = datePresetBounds(preset, today);
    update({
      preset,
      from: bounds.from,
      to: bounds.to,
      brushFrom: "",
      brushTo: "",
    });
  };
  const editDate = (key: "from" | "to", value: string) => {
    const bounds =
      filters.preset === "custom"
        ? { from: filters.from, to: filters.to }
        : datePresetBounds(filters.preset, today);
    update({
      ...bounds,
      preset: "custom",
      [key]: value,
      brushFrom: "",
      brushTo: "",
    });
  };
  const bounds =
    filters.preset === "custom"
      ? { from: filters.from, to: filters.to }
      : datePresetBounds(filters.preset, today);
  const brushStartIndex = filters.brushFrom
    ? Math.max(
        0,
        navigatorRuns.findIndex(run => run.day! >= filters.brushFrom)
      )
    : 0;
  const brushEndIndex = filters.brushTo
    ? navigatorRuns.reduce(
        (last, run, index) => (run.day! <= filters.brushTo ? index : last),
        0
      )
    : Math.max(0, navigatorRuns.length - 1);
  const applyBrush = (range: { startIndex?: number; endIndex?: number }) => {
    if (range.startIndex === undefined || range.endIndex === undefined) return;
    const next = brushDateBounds(
      navigatorRuns,
      range.startIndex,
      range.endIndex
    );
    if (next)
      update(
        range.startIndex === 0 && range.endIndex === navigatorRuns.length - 1
          ? { brushFrom: "", brushTo: "" }
          : next
      );
  };
  const badgeList: Array<{ label: string; clear: () => void }> = [];
  if (filters.preset !== "all")
    badgeList.push({
      label:
        filters.preset === "custom"
          ? `${bounds.from || "…"} → ${bounds.to || "…"}`
          : t(`最近 ${filters.preset} 天`, `Last ${filters.preset} days`),
      clear: () => changePreset("all"),
    });
  for (const key of ["type", "route", "shoe"] as const)
    if (filters[key])
      badgeList.push({
        label: `${t(key === "type" ? "類型" : key === "route" ? "路線" : "跑鞋", key)}: ${filters[key]}`,
        clear: () => update({ [key]: "" }),
      });
  if (filters.month)
    badgeList.push({
      label: `${t("月份", "Month")}: ${filters.month}`,
      clear: () => update({ month: "" }),
    });
  if (filters.distanceMin || filters.distanceMax)
    badgeList.push({
      label: `${filters.distanceMin || "…"}–${filters.distanceMax || "…"} km`,
      clear: () => update({ distanceMin: "", distanceMax: "" }),
    });
  if (filters.metricMin || filters.metricMax)
    badgeList.push({
      label: `${isZh ? METRIC_INFO[filters.metric].zh : METRIC_INFO[filters.metric].en}: ${filters.metricMin || "…"}–${filters.metricMax || "…"} ${METRIC_INFO[filters.metric].unit}`,
      clear: () => update({ metricMin: "", metricMax: "" }),
    });
  for (const [key, bins] of [
    ["paceBin", PACE_BINS],
    ["distanceBin", DISTANCE_BINS],
    ["heartRateBin", HEART_RATE_BINS],
  ] as const) {
    const bin = bins.find(item => item.key === filters[key]);
    if (bin)
      badgeList.push({
        label: `${t(key === "paceBin" ? "配速" : key === "distanceBin" ? "距離" : "平均心率", key === "paceBin" ? "Pace" : key === "distanceBin" ? "Distance" : "Average HR")}: ${isZh ? bin.zh : bin.en}${key === "paceBin" ? " min/km" : ""}`,
        clear: () => update({ [key]: "" }),
      });
  }
  if (filters.brushFrom || filters.brushTo)
    badgeList.push({
      label: `${t("圖表日期", "Chart dates")}: ${filters.brushFrom} → ${filters.brushTo}`,
      clear: () => update({ brushFrom: "", brushTo: "" }),
    });

  const renderDot = (props: unknown, key: TrendMetric, active = false) => {
    const dot = props as {
      cx?: number;
      cy?: number;
      payload?: AnalyticsRun;
      index?: number;
    };
    if (
      dot.cx == null ||
      dot.cy == null ||
      !Number.isFinite(dot.cy) ||
      !dot.payload ||
      dot.payload.metrics[key] === null
    )
      return <g key={`${key}-${dot.index}`} />;
    const run = dot.payload;
    const open = () => {
      if (run.id !== null) onOpenRun(run.id);
    };
    return (
      <circle
        key={`${key}-${run.id}-${dot.index}`}
        cx={dot.cx}
        cy={dot.cy}
        r={active ? 7 : plottedRuns.length > 150 ? 2.5 : 4}
        fill={METRIC_INFO[key].color}
        stroke="var(--card)"
        strokeWidth={1.5}
        style={{ cursor: run.id !== null ? "pointer" : "default" }}
        role={run.id !== null ? "button" : undefined}
        tabIndex={run.id !== null && active ? 0 : -1}
        aria-label={t(
          `開啟 ${run.day} 跑步 #${run.id}，${METRIC_INFO[key].zh} ${formatMetric(run.metrics[key], key)}`,
          `Open run #${run.id}, ${run.day}, ${METRIC_INFO[key].en} ${formatMetric(run.metrics[key], key)}`
        )}
        onClick={open}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
      />
    );
  };

  const binPanel = (
    key: "pace" | "distance" | "heartRate",
    bins: ReturnType<typeof distribution>
  ) => {
    const filterKey =
      key === "pace"
        ? "paceBin"
        : key === "distance"
          ? "distanceBin"
          : "heartRateBin";
    const title =
      key === "pace"
        ? t("配速分佈", "Pace distribution")
        : key === "distance"
          ? t("距離分佈", "Distance distribution")
          : t("每次跑步平均心率分佈", "Run-average HR distribution");
    const sampleCount = selected.filter(
      run => run.metrics[key] !== null
    ).length;
    return (
      <ChartPanel
        key={key}
        title={title}
        testId={`analytics-${key}-distribution`}
        note={`${sampleCount}/${selected.length} ${t("次有有效紀錄", "runs with recorded values")} · ${key === "pace" ? "min/km · " : ""}${t("下界包含，上界不包含", "Lower inclusive, upper exclusive")}${key === "heartRate" ? t("；不是心率區間停留時間", "; not time in HR zones") : ""}`}
      >
        {sampleCount > 0 ? (
          <div
            className="min-w-0"
            data-running-motion="chart"
            data-testid={`analytics-plot-${key}`}
            role="img"
            aria-label={title}
          >
            <ResponsiveContainer width="100%" height={185}>
              <BarChart
                data={bins}
                margin={{ top: 8, right: 6, left: -22, bottom: 6 }}
                accessibilityLayer
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey={isZh ? "zh" : "en"}
                  tick={tickStyle}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  allowDecimals={false}
                  tick={tickStyle}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  isAnimationActive={false}
                  cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                  contentStyle={{
                    background: "var(--popover)",
                    color: "var(--popover-foreground)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                  }}
                  formatter={(value: number) => [value, t("跑步次數", "Runs")]}
                />
                <Bar
                  dataKey="count"
                  fill={METRIC_INFO[key].color}
                  radius={[5, 5, 0, 0]}
                  cursor="pointer"
                  isAnimationActive={false}
                  onClick={entry => {
                    const datum = datumOf(entry);
                    if (typeof datum?.key === "string")
                      toggleFilter(filterKey, datum.key);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyChart isZh={isZh} />
        )}
        <div
          className="mt-3 flex flex-wrap gap-2"
          aria-label={t(`${title}篩選按鈕`, `${title} filter buttons`)}
        >
          {bins.map(bin => (
            <button
              type="button"
              key={bin.key}
              data-testid={`analytics-bin-${key}-${bin.key}`}
              aria-pressed={filters[filterKey] === bin.key}
              className={`${chipClass} ${filters[filterKey] === bin.key ? selectedChip : idleChip}`}
              onClick={() => toggleFilter(filterKey, bin.key)}
            >
              <span>{isZh ? bin.zh : bin.en}</span>
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {bin.count}
              </span>
            </button>
          ))}
        </div>
      </ChartPanel>
    );
  };

  return (
    <section
      ref={chartMotionRef}
      aria-labelledby={headingId}
      aria-busy={isLoading}
      data-running-analytics="studio"
      data-testid="running-analytics-studio"
      className="min-w-0 space-y-4 text-foreground"
    >
      <header className="relative min-w-0 overflow-hidden rounded-2xl border border-teal-500/20 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-teal-300">
              <Activity className="h-4 w-4" aria-hidden />
              Running analytics
            </p>
            <h3
              id={headingId}
              className="mt-2 text-xl font-bold tracking-tight sm:text-2xl"
            >
              {t(
                "把每次跑步，連成你的進步軌跡",
                "Every run. One connected story."
              )}
            </h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              {t(
                "直接點選圖表篩選同一組跑步紀錄，疊加指標比較，或拖動日期範圍聚焦你的訓練。",
                "Filter runs directly from charts, overlay metrics, and focus your training with a shared date range."
              )}
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-300">
              {t("所選 / 全部紀錄", "Selected / total records")}
            </p>
            <p
              className="mt-1 text-2xl font-bold tabular-nums"
              data-testid="analytics-selected-count"
            >
              {selected.length}
              <span className="ml-2 text-sm font-normal text-slate-400">
                / {declaredTotal ?? "?"}
              </span>
            </p>
          </div>
        </div>
        <p
          role="status"
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center gap-2 text-xs leading-5 text-slate-300"
          data-testid="analytics-history-status"
        >
          {isLoading && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          )}
          {t("已載入", "Loaded")} {logs.length}
          {declaredTotal !== null
            ? ` / ${declaredTotal}`
            : t(
                "；總數未提供，完整性未知",
                "; total not supplied, completeness unknown"
              )}{" "}
          ·{" "}
          {isLoading
            ? t(
                "正在載入歷史；圖表暫以已載入紀錄計算",
                "Loading history; charts currently use loaded records"
              )
            : incomplete
              ? t(
                  "歷史未完整；圖表及統計僅限已載入紀錄",
                  "Incomplete history; charts and statistics use loaded records only"
                )
              : declaredTotal !== null
                ? t("全部紀錄已載入", "All records loaded")
                : t(
                    "統計只涵蓋所提供紀錄",
                    "Statistics cover supplied records only"
                  )}{" "}
          · {t(`香港日期，截至 ${today}`, `Hong Kong dates, through ${today}`)}
        </p>
      </header>
      {error && (
        <div
          role="alert"
          data-testid="analytics-error"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-800 dark:text-red-200"
        >
          {t(
            "歷史載入出錯；現有圖表只反映已載入資料。",
            "History loading failed; existing charts show loaded data only."
          )}{" "}
          {error}
        </div>
      )}
      {invalidDateCount > 0 && (
        <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-amber-800 dark:text-amber-200">
          {t(
            `${invalidDateCount} 次紀錄日期無效／缺漏，未納入有日期界限的組別及趨勢；並沒有當作今天。`,
            `${invalidDateCount} runs have missing/invalid dates, excluded from date-bounded cohorts and trends; not treated as today.`
          )}
        </p>
      )}
      <section
        className={panelClass}
        aria-label={t("共同篩選", "Shared cohort filters")}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="flex items-center gap-2 font-semibold">
              <Filter
                className="h-4 w-4 text-teal-600 dark:text-teal-400"
                aria-hidden
              />
              {t("一組篩選，所有圖表同步", "One cohort, every chart in sync")}
            </h4>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t(
                "所有條件取交集。按圖表或下方按鈕加入篩選；再按一次取消。",
                "All conditions intersect. Select a chart or its button to filter; select again to clear."
              )}
            </p>
          </div>
          <button
            type="button"
            className={`${chipClass} ${idleChip}`}
            onClick={reset}
            data-testid="analytics-reset"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            {t("重設全部篩選", "Reset all filters")}
          </button>
        </div>
        <div
          className="mb-4 flex flex-wrap gap-2"
          aria-label={t("日期預設", "Date presets")}
        >
          {(["30", "90", "365", "all", "custom"] as DatePreset[]).map(
            preset => (
              <button
                type="button"
                key={preset}
                data-testid={`analytics-preset-${preset}`}
                aria-pressed={filters.preset === preset}
                onClick={() => changePreset(preset)}
                className={`${chipClass} ${filters.preset === preset ? selectedChip : idleChip}`}
              >
                {preset === "all"
                  ? t("全部歷史", "All history")
                  : preset === "custom"
                    ? t("自訂日期", "Custom dates")
                    : t(`${preset} 天`, `${preset} days`)}
              </button>
            )
          )}
          <button
            type="button"
            data-testid="analytics-advanced-toggle"
            aria-expanded={advancedOpen}
            aria-controls={advancedId}
            className={`${chipClass} ${advancedOpen ? selectedChip : idleChip}`}
            onClick={() => setAdvancedOpen(open => !open)}
          >
            <Filter className="h-3.5 w-3.5" aria-hidden />
            {t("進階篩選", "Advanced filters")}
            <span aria-hidden>{advancedOpen ? "−" : "+"}</span>
          </button>
        </div>
        <div
          ref={advancedMotionRef}
          id={advancedId}
          data-running-motion="filters"
          data-testid="analytics-advanced-filters"
          hidden={!advancedOpen}
        >
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              title={t("開始日期（香港，包含）", "From date (HK, inclusive)")}
            >
              <input
                type="date"
                className={controlClass}
                data-testid="analytics-date-from"
                value={bounds.from}
                onChange={event => editDate("from", event.target.value)}
              />
            </Field>
            <Field
              title={t("結束日期（香港，包含）", "To date (HK, inclusive)")}
            >
              <input
                type="date"
                className={controlClass}
                data-testid="analytics-date-to"
                value={bounds.to}
                onChange={event => editDate("to", event.target.value)}
              />
            </Field>
            {(["type", "route", "shoe"] as const).map(key => (
              <Field
                key={key}
                title={t(
                  key === "type"
                    ? "跑步類型"
                    : key === "route"
                      ? "路線類型"
                      : "跑鞋",
                  key === "type"
                    ? "Run type"
                    : key === "route"
                      ? "Route type"
                      : "Shoe"
                )}
              >
                <select
                  className={controlClass}
                  data-testid={`analytics-filter-${key}`}
                  value={filters[key]}
                  onChange={event =>
                    update({
                      [key]: event.target.value,
                      brushFrom: "",
                      brushTo: "",
                    })
                  }
                >
                  <option value="">{t("全部", "All")}</option>
                  {options[key].map(value => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
            <Field
              title={t(
                "最小距離（km，包含）",
                "Minimum distance (km, inclusive)"
              )}
            >
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                className={controlClass}
                placeholder="—"
                value={filters.distanceMin}
                data-testid="analytics-distance-min"
                onChange={event => update({ distanceMin: event.target.value })}
              />
            </Field>
            <Field
              title={t(
                "最大距離（km，包含）",
                "Maximum distance (km, inclusive)"
              )}
            >
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                className={controlClass}
                placeholder="—"
                value={filters.distanceMax}
                data-testid="analytics-distance-max"
                onChange={event => update({ distanceMax: event.target.value })}
              />
            </Field>
          </div>
          <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 rounded-xl bg-muted/35 p-3 sm:grid-cols-3">
            <Field title={t("數值篩選指標", "Numeric range metric")}>
              <select
                value={filters.metric}
                className={controlClass}
                data-testid="analytics-range-metric"
                onChange={event =>
                  update({
                    metric: event.target.value as MetricKey,
                    metricMin: "",
                    metricMax: "",
                  })
                }
              >
                {(Object.keys(METRIC_INFO) as MetricKey[]).map(key => (
                  <option key={key} value={key}>
                    {isZh ? METRIC_INFO[key].zh : METRIC_INFO[key].en} (
                    {METRIC_INFO[key].unit})
                  </option>
                ))}
              </select>
            </Field>
            <Field
              title={t(
                `下限（${METRIC_INFO[filters.metric].unit}，包含）`,
                `Minimum (${METRIC_INFO[filters.metric].unit}, inclusive)`
              )}
            >
              <input
                type="number"
                step="any"
                className={controlClass}
                placeholder="—"
                value={filters.metricMin}
                data-testid="analytics-metric-min"
                onChange={event => update({ metricMin: event.target.value })}
              />
            </Field>
            <Field
              title={t(
                `上限（${METRIC_INFO[filters.metric].unit}，包含）`,
                `Maximum (${METRIC_INFO[filters.metric].unit}, inclusive)`
              )}
            >
              <input
                type="number"
                step="any"
                className={controlClass}
                placeholder="—"
                value={filters.metricMax}
                data-testid="analytics-metric-max"
                onChange={event => update({ metricMax: event.target.value })}
              />
            </Field>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
            {t(
              "配速篩選輸入秒/km（例如 5:30 = 330）；時間輸入分鐘。空白不設界限，缺值不會被當作 0。",
              "Pace ranges use seconds/km (5:30 = 330); duration uses minutes. Blank bounds are open; missing values are not zero."
            )}
          </p>
        </div>
        {badgeList.length > 0 && (
          <div
            className="mt-4 flex flex-wrap gap-2"
            aria-label={t(
              "目前篩選，可逐一移除",
              "Active filters, select to remove"
            )}
            data-testid="analytics-active-filters"
          >
            {badgeList.map((badge, index) => (
              <button
                key={`${badge.label}-${index}`}
                type="button"
                className={`${chipClass} ${selectedChip}`}
                onClick={badge.clear}
                aria-label={t(
                  `移除篩選：${badge.label}`,
                  `Remove filter: ${badge.label}`
                )}
              >
                <span className="break-all text-left">{badge.label}</span>
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden />
              </button>
            ))}
          </div>
        )}
      </section>
      <div
        className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-5"
        data-testid="analytics-summary"
      >
        {[
          {
            label: t("跑步次數", "Runs"),
            value: String(summary.count),
            note: t("目前所選組別", "Selected cohort"),
          },
          {
            label: t("累積距離", "Total distance"),
            value: formatMetric(summary.distance, "distance"),
            note: `${summary.distanceSamples}/${summary.count} ${t("次有距離", "distance samples")}`,
          },
          {
            label: t("累積跑步時間", "Total duration"),
            value: formatMetric(summary.durationMinutes, "duration"),
            note: `${summary.durationSamples}/${summary.count} ${t("次有時間", "duration samples")}`,
          },
          {
            label: t("紀錄配速平均", "Mean recorded pace"),
            value: formatMetric(summary.pace, "pace"),
            note: t(
              `${summary.paceSamples} 次；每次等權算術平均`,
              `${summary.paceSamples} runs; equal-weight arithmetic mean`
            ),
          },
          {
            label: t("跑步平均心率", "Mean run-average HR"),
            value: formatMetric(summary.heartRate, "heartRate"),
            note: t(
              `${summary.hrSamples} 次有心率；每次等權`,
              `${summary.hrSamples} HR samples; equal run weight`
            ),
          },
        ].map(card => (
          <div
            key={card.label}
            className="min-w-0 rounded-2xl border border-border/70 bg-card/90 p-4 text-card-foreground"
          >
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="mt-2 break-words text-lg font-bold tabular-nums tracking-tight sm:text-xl">
              {card.value}
            </p>
            <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
              {card.note}
            </p>
          </div>
        ))}
      </div>
      <ChartPanel
        title={t("每次跑步 · 互動趨勢", "Every run · interactive trends")}
        testId="analytics-trend"
        note={t(
          "每個數據點是一筆跑步；保留同日多次紀錄，按時間及 ID 排序。點選數據點開啟詳情。",
          "Every point is one run; same-day runs stay separate, ordered by time then ID. Select a point for details."
        )}
      >
        <div
          className="flex flex-wrap gap-2"
          aria-label={t("疊加指標選擇", "Overlay metric selection")}
        >
          {TREND_METRICS.map(key => (
            <button
              type="button"
              key={key}
              data-testid={`analytics-toggle-${key}`}
              aria-pressed={metrics.includes(key)}
              disabled={metrics.length === 1 && metrics.includes(key)}
              className={`${chipClass} ${metrics.includes(key) ? selectedChip : idleChip}`}
              onClick={() =>
                setMetrics(current =>
                  current.includes(key)
                    ? current.filter(metric => metric !== key)
                    : [...current, key]
                )
              }
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: METRIC_INFO[key].color }}
              />
              {isZh ? METRIC_INFO[key].zh : METRIC_INFO[key].en}
              {metrics.includes(key) && (
                <Check className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          ))}
        </div>
        <div
          className="mt-4 rounded-xl border border-border/60 bg-muted/25 px-3 py-2 text-xs leading-5 text-muted-foreground"
          data-testid="analytics-scale-note"
        >
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <Layers3 className="h-3.5 w-3.5" aria-hidden />
            {normalized
              ? t(
                  "3 個或以上指標：獨立 0–100 正規化",
                  "3+ metrics: independent 0–100 normalization"
                )
              : t(
                  "1–2 個指標：原始單位，獨立標示坐標軸",
                  "1–2 metrics: raw units, separately labeled axes"
                )}
          </span>
          {normalized
            ? t(
                "每條線按目前組別自身最小／最大值縮放，並非同一單位或表現分數；固定值顯示在 50，缺值保留斷線。",
                "Each line uses its own cohort min/max, not common units or a performance score. Constant series sit at 50; missing values stay gaps."
              )
            : t(
                "配速軸顯示 min/km，數值越低越快；沒有把配速與心率放在同一單位。",
                "Pace ticks show min/km; lower is faster. Pace and HR do not share raw units."
              )}
        </div>
        {plottedRuns.length > 0 ? (
          <div
            className="mt-4 min-w-0"
            data-running-motion="chart"
            data-testid="analytics-plot-trend"
            role="img"
            aria-label={t("所選每次跑步趨勢圖", "Selected run trend chart")}
          >
            <ResponsiveContainer width="100%" height={310}>
              <ComposedChart
                data={plottedRuns}
                margin={{
                  top: 22,
                  right: normalized || metrics.length === 1 ? 12 : 8,
                  bottom: 10,
                  left: 8,
                }}
                accessibilityLayer
              >
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="index"
                  type="category"
                  allowDuplicatedCategory
                  tickFormatter={value =>
                    formatHKShortDate(plottedRuns[Number(value)]?.day)
                  }
                  tick={tickStyle}
                  minTickGap={35}
                  axisLine={false}
                  tickLine={false}
                />
                {normalized ? (
                  <YAxis
                    yAxisId="normalized"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tick={tickStyle}
                    width={50}
                    axisLine={false}
                    tickLine={false}
                    label={{
                      value: "0–100",
                      position: "insideTopLeft",
                      offset: 4,
                      dy: -18,
                      fill: "var(--muted-foreground)",
                      fontSize: 11,
                    }}
                  />
                ) : (
                  metrics.map((key, index) => (
                    <YAxis
                      key={key}
                      yAxisId={key}
                      orientation={index === 0 ? "left" : "right"}
                      width={key === "pace" ? 60 : 55}
                      domain={["auto", "auto"]}
                      tick={{ ...tickStyle, fill: METRIC_INFO[key].color }}
                      tickFormatter={value =>
                        key === "pace"
                          ? formatPaceSeconds(Number(value))
                          : String(Number(Number(value).toFixed(1)))
                      }
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: `${isZh ? METRIC_INFO[key].zh : METRIC_INFO[key].en} (${key === "pace" ? "min/km" : METRIC_INFO[key].unit})`,
                        position:
                          index === 0 ? "insideTopLeft" : "insideTopRight",
                        offset: 4,
                        dy: -18,
                        fill: METRIC_INFO[key].color,
                        fontSize: 10,
                      }}
                    />
                  ))
                )}
                <Tooltip
                  isAnimationActive={false}
                  filterNull={false}
                  content={
                    <RunTooltip
                      metrics={metrics}
                      isZh={isZh}
                      normalized={normalized}
                    />
                  }
                />
                {metrics.map(key => (
                  <Line
                    key={key}
                    type="linear"
                    dataKey={key}
                    yAxisId={normalized ? "normalized" : key}
                    stroke={METRIC_INFO[key].color}
                    strokeWidth={2.2}
                    connectNulls={false}
                    isAnimationActive={false}
                    dot={props => renderDot(props, key)}
                    activeDot={(props: unknown) => renderDot(props, key, true)}
                  />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="mt-4">
            <EmptyChart isZh={isZh} />
          </div>
        )}
        {normalized && (
          <div
            className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-muted-foreground"
            data-testid="analytics-normalized-ranges"
          >
            {metrics.map(key => (
              <span key={key}>
                <span style={{ color: METRIC_INFO[key].color }}>
                  {isZh ? METRIC_INFO[key].zh : METRIC_INFO[key].en}
                </span>
                :{" "}
                {ranges[key]
                  ? `${formatMetric(ranges[key]!.min, key)} → ${formatMetric(ranges[key]!.max, key)}`
                  : "—"}
              </span>
            ))}
          </div>
        )}
        <div
          className="mt-5 rounded-xl border border-border/70 bg-muted/20 p-3"
          data-testid="analytics-brush"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-semibold">
              <CalendarRange
                className="h-4 w-4 text-teal-600 dark:text-teal-400"
                aria-hidden
              />
              {t(
                "日期範圍 · 拖動兩端同步篩選所有圖表",
                "Date range · drag ends to filter all charts"
              )}
            </p>
            {(filters.brushFrom || filters.brushTo) && (
              <button
                type="button"
                className={`${chipClass} ${idleChip}`}
                onClick={() => update({ brushFrom: "", brushTo: "" })}
                data-testid="analytics-brush-reset"
              >
                {t("清除圖表日期範圍", "Clear chart date range")}
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
            {t(
              "導覽列保留目前其他篩選的所有跑步，不裁切最近 12／20 次。日期包含兩端及同日所有紀錄；鍵盤操作可使用上方開始／結束日期。",
              "Navigator retains every run matching other filters, not the last 12/20. Bounds include both dates and all same-day runs; use From/To date fields for keyboard selection."
            )}
          </p>
          {navigatorRuns.length > 1 && (
            <div className="mt-2 h-14 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={navigatorRuns}
                  margin={{ left: 8, right: 8, top: 8, bottom: 0 }}
                >
                  <Brush
                    dataKey="day"
                    startIndex={brushStartIndex}
                    endIndex={brushEndIndex}
                    height={32}
                    travellerWidth={12}
                    stroke="#14b8a6"
                    fill="var(--card)"
                    tickFormatter={value => formatHKShortDate(String(value))}
                    onChange={applyBrush}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {filters.brushFrom || bounds.from || navigatorRuns[0]?.day || "—"} →{" "}
            {filters.brushTo ||
              bounds.to ||
              navigatorRuns[navigatorRuns.length - 1]?.day ||
              "—"}{" "}
            · {selected.length} {t("次所選跑步", "selected runs")}
          </p>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Field
              title={t(
                "開啟所選跑步詳情（鍵盤亦可操作）",
                "Open a selected run (keyboard accessible)"
              )}
            >
              <select
                className={controlClass}
                data-testid="analytics-run-picker"
                value={
                  selected.some(run => String(run.id) === detailsRunId)
                    ? detailsRunId
                    : ""
                }
                onChange={event => setDetailsRunId(event.target.value)}
              >
                <option value="">{t("選擇跑步紀錄…", "Choose a run…")}</option>
                {selected
                  .filter(run => run.id !== null)
                  .map((run, index) => (
                    <option key={`${run.id}-${index}`} value={String(run.id)}>
                      {run.day ? formatHKDate(run.day) : "—"} · #{run.id} ·{" "}
                      {run.type || "—"} ·{" "}
                      {formatMetric(run.metrics.distance, "distance")}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
          <button
            type="button"
            className={`${chipClass} ${selectedChip}`}
            disabled={!selected.some(run => String(run.id) === detailsRunId)}
            data-testid="analytics-open-run"
            onClick={() => {
              const run = selected.find(row => String(row.id) === detailsRunId);
              if (run?.id !== null && run?.id !== undefined) onOpenRun(run.id);
            }}
          >
            {t("開啟詳情", "Open details")}
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </ChartPanel>
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartPanel
          title={t("每月累積距離", "Monthly distance")}
          testId="analytics-monthly"
          note={t(
            "香港月份 · 點選月份即篩選整個分析組別。缺漏距離不補 0。",
            "HK calendar months · select a month to filter the whole cohort. Missing distance is not zero."
          )}
        >
          {months.some(month => month.distance !== null) ? (
            <div
              data-running-motion="chart"
              data-testid="analytics-plot-monthly"
              role="img"
              aria-label={t("每月累積距離圖", "Monthly distance chart")}
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  key={months.map(month => month.month).join("|")}
                  data={months}
                  margin={{ top: 8, left: -12, right: 10, bottom: 8 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="month"
                    tick={tickStyle}
                    minTickGap={22}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                    label={{
                      value: "km",
                      position: "insideTopLeft",
                      fill: "var(--muted-foreground)",
                      fontSize: 10,
                    }}
                  />
                  <Tooltip
                    isAnimationActive={false}
                    cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                    contentStyle={{
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      borderColor: "var(--border)",
                      borderRadius: 12,
                    }}
                    formatter={(value: number) => [
                      formatMetric(value, "distance"),
                      t("累積距離", "Distance"),
                    ]}
                  />
                  <Bar
                    dataKey="distance"
                    fill="#14b8a6"
                    radius={[5, 5, 0, 0]}
                    cursor="pointer"
                    isAnimationActive={false}
                    onClick={entry => {
                      const datum = datumOf(entry);
                      if (typeof datum?.month === "string")
                        toggleFilter("month", datum.month);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart isZh={isZh} />
          )}
          <div
            className="mt-3 flex flex-wrap gap-2"
            aria-label={t("月份篩選按鈕", "Month filter buttons")}
          >
            {months.map(month => (
              <button
                type="button"
                key={month.month}
                data-testid={`analytics-month-${month.month}`}
                aria-pressed={filters.month === month.month}
                className={`${chipClass} ${filters.month === month.month ? selectedChip : idleChip}`}
                onClick={() => toggleFilter("month", month.month)}
              >
                {month.month}
                <span className="text-muted-foreground">
                  {formatMetric(month.distance, "distance")}
                </span>
              </button>
            ))}
          </div>
        </ChartPanel>
        <ChartPanel
          title={t("跑鞋比較", "Shoe comparison")}
          testId="analytics-shoes"
          note={t(
            "目前組別累積距離；每雙跑鞋顯示紀錄配速算術平均。不是跑鞋效能因果結論。",
            "Cohort distance and arithmetic mean recorded pace per shoe. Not a causal claim about shoe performance."
          )}
        >
          {shoes.some(shoe => shoe.distance !== null) ? (
            <div
              data-running-motion="chart"
              data-testid="analytics-plot-shoes"
              role="img"
              aria-label={t("跑鞋累積距離圖", "Shoe distance chart")}
            >
              <ResponsiveContainer
                width="100%"
                height={Math.max(200, shoes.length * 35 + 45)}
              >
                <BarChart
                  data={shoes}
                  layout="vertical"
                  margin={{ top: 4, left: 4, right: 18, bottom: 4 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    horizontal={false}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    type="number"
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                    unit=" km"
                  />
                  <YAxis
                    dataKey="shoe"
                    type="category"
                    tick={tickStyle}
                    width={95}
                    tickFormatter={value =>
                      String(value).length > 14
                        ? `${String(value).slice(0, 13)}…`
                        : String(value)
                    }
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    isAnimationActive={false}
                    cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                    contentStyle={{
                      background: "var(--popover)",
                      color: "var(--popover-foreground)",
                      borderColor: "var(--border)",
                      borderRadius: 12,
                    }}
                    formatter={(value: number) => [
                      formatMetric(value, "distance"),
                      t("累積距離", "Distance"),
                    ]}
                  />
                  <Bar
                    dataKey="distance"
                    fill="#818cf8"
                    radius={[0, 5, 5, 0]}
                    cursor="pointer"
                    isAnimationActive={false}
                    onClick={entry => {
                      const datum = datumOf(entry);
                      if (typeof datum?.shoe === "string")
                        toggleFilter("shoe", datum.shoe);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart isZh={isZh} />
          )}
          <div
            className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2"
            aria-label={t("跑鞋篩選按鈕", "Shoe filter buttons")}
          >
            {shoes.map(shoe => (
              <button
                type="button"
                key={shoe.shoe}
                data-testid="analytics-shoe-chip"
                aria-pressed={filters.shoe === shoe.shoe}
                className={`${chipClass} flex-col !items-start text-left ${filters.shoe === shoe.shoe ? selectedChip : idleChip}`}
                onClick={() => toggleFilter("shoe", shoe.shoe)}
              >
                <span className="max-w-full break-words font-semibold">
                  {shoe.shoe}
                </span>
                <span className="max-w-full break-words text-[11px] leading-5 text-muted-foreground">
                  {shoe.count} {t("次", "runs")} ·{" "}
                  {formatMetric(shoe.distance, "distance")}
                  <br />
                  {formatMetric(shoe.pace, "pace")} ({shoe.paceSamples}{" "}
                  {t("次配速樣本", "pace samples")})
                </span>
              </button>
            ))}
          </div>
          {selected.some(run => !run.shoe) && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              {t(
                `${selected.filter(run => !run.shoe).length} 次未填跑鞋，不納入跑鞋比較；仍包含在共同組別及總計。`,
                `${selected.filter(run => !run.shoe).length} runs have no shoe, excluded from shoe comparison but retained in cohort totals.`
              )}
            </p>
          )}
        </ChartPanel>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        {binPanel("pace", paceBins)}
        {binPanel("distance", distanceBins)}
      </div>
      {binPanel("heartRate", hrBins)}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-500/20 bg-teal-500/5 p-4">
        <div>
          <p className="text-sm font-semibold">
            {t(
              `查看目前所選的 ${selected.length} 次跑步`,
              `Inspect these ${selected.length} selected runs`
            )}
          </p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {t(
              "傳送目前所有篩選交集的原始紀錄至紀錄頁，不限當前分頁。",
              "Send all raw records matching this cohort to the records tab, not just a page."
            )}
          </p>
        </div>
        {onShowRecords && (
          <button
            type="button"
            data-testid="analytics-show-records"
            disabled={!selected.length}
            className={`${chipClass} ${selectedChip}`}
            onClick={() => onShowRecords(selected.map(run => run.raw))}
          >
            {t("預覽所選紀錄", "Preview selected records")}
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}
