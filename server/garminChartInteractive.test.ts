// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDisplayPoints,
  clampElapsedRange,
  formatElapsed,
  formatMetricValue,
  fullElapsedRange,
  getMetricValue,
  MAX_DISPLAY_POINTS,
  normalizeOverlayValue,
  normalizeTimeSeries,
  pointsInElapsedRange,
  rawMetricDomain,
  summarizeMetrics,
  CHART_METRICS,
} from "../client/src/lib/garminChartAnalysis";

const state = vi.hoisted(() => ({
  language: "zh",
  data: [] as any[],
  axes: [] as any[],
  lines: [] as any[],
  brush: null as any,
  routeSource: null as unknown,
  tooltipPoint: null as any,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: state.language, resolvedLanguage: state.language },
  }),
}));
vi.mock("../client/src/components/GarminRouteAnalysis", () => ({
  default: ({ timeSeries }: any) => {
    state.routeSource = timeSeries;
    return null;
  },
}));
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) =>
    React.createElement("div", null, children),
  ComposedChart: ({ data, children }: any) => {
    if (
      React.Children.toArray(children).some(
        (child: any) => child.type?.displayName === "TestLine"
      )
    )
      state.data = data;
    return React.createElement("div", null, children);
  },
  Line: Object.assign(
    (props: any) => {
      state.lines.push(props);
      return null;
    },
    { displayName: "TestLine" }
  ),
  YAxis: (props: any) => {
    state.axes.push(props);
    return null;
  },
  XAxis: () => null,
  CartesianGrid: () => null,
  Brush: (props: any) => {
    state.brush = props;
    return null;
  },
  Tooltip: ({ content }: any) =>
    state.tooltipPoint
      ? React.cloneElement(content, {
          active: true,
          payload: [{ payload: state.tooltipPoint }],
        })
      : null,
}));
import GarminTimeSeriesChart from "../client/src/components/GarminTimeSeriesChart";

function display(
  points: ReturnType<typeof normalizeTimeSeries>,
  metrics: (typeof CHART_METRICS)[number][] = ["pace", "heartRate"],
  axis: "time" | "distance" = "time",
  normalized = false
) {
  return buildDisplayPoints(
    points,
    axis,
    metrics,
    summarizeMetrics(points),
    normalized
  );
}

describe("Garmin chart full-resolution analysis", () => {
  it("normalizes finite numeric strings, sorts without mutating source and never replaces absence with zero", () => {
    const source = [
      {
        elapsedSec: "2",
        paceSecPerKm: "299.6",
        heartRate: "150",
        cadence: "0",
        power: "0",
        altitudeM: "-12.5",
        distanceKm: null,
      },
      {
        elapsedSec: 0,
        paceSecPerKm: 0,
        heartRate: -1,
        cadence: "",
        power: undefined,
        altitudeM: 0,
        distanceKm: "0",
      },
      { elapsedSec: -1, paceSecPerKm: 200 },
      { elapsedSec: "no", heartRate: 160 },
      { elapsedSec: Infinity },
    ];
    const snapshot = JSON.stringify(source);
    const points = normalizeTimeSeries(source);
    expect(points.map(point => point.elapsedSec)).toEqual([0, 2]);
    expect(points[0]).toMatchObject({
      paceSecPerKm: null,
      heartRate: null,
      cadence: null,
      power: null,
      altitudeM: 0,
      distanceKm: 0,
    });
    expect(points[1]).toMatchObject({
      paceSecPerKm: 299.6,
      heartRate: 150,
      cadence: 0,
      power: 0,
      altitudeM: -12.5,
      distanceKm: null,
    });
    expect(JSON.stringify(source)).toBe(snapshot);
  });

  it("uses inclusive elapsed bounds including duplicates and samples with no distance", () => {
    const points = normalizeTimeSeries([
      { elapsedSec: 0 },
      { elapsedSec: 10 },
      { elapsedSec: 10 },
      { elapsedSec: 11, distanceKm: 1 },
      { elapsedSec: 20 },
    ]);
    expect(
      pointsInElapsedRange(points, [10, 20]).map(point => point.elapsedSec)
    ).toEqual([10, 10, 11, 20]);
    expect(pointsInElapsedRange(points, [20, 10])).toHaveLength(4);
    expect(pointsInElapsedRange(points, [10, 10])).toHaveLength(2);
    expect(fullElapsedRange(points)).toEqual([0, 20]);
    expect(clampElapsedRange([-10, 500], [0, 20])).toEqual([0, 20]);
  });

  it("computes arithmetic sample means rather than time weighted or distance-derived pace", () => {
    const points = normalizeTimeSeries([
      { elapsedSec: 0, heartRate: 100, paceSecPerKm: 200 },
      { elapsedSec: 1, heartRate: 200, paceSecPerKm: 400 },
      { elapsedSec: 1000, heartRate: 300 },
    ]);
    expect(summarizeMetrics(points).heartRate.mean).toBeCloseTo(200);
    expect(summarizeMetrics(points).pace).toEqual({
      min: 200,
      max: 400,
      mean: 300,
      count: 2,
    });
    expect(summarizeMetrics(points).power.mean).toBeNull();
  });

  it("uses every raw sample for statistics, not the 720 display rows", () => {
    const source = Array.from({ length: 4000 }, (_, elapsedSec) => ({
      elapsedSec,
      heartRate: 100,
    }));
    const points = normalizeTimeSeries(source);
    const initiallySkipped = points.findIndex(
      point =>
        !display(points).some(
          row => !row.gapMarker && row.elapsedSec === point.elapsedSec
        )
    );
    points[initiallySkipped].heartRate = 200;
    const rows = display(points);
    expect(rows.length).toBeLessThanOrEqual(MAX_DISPLAY_POINTS);
    expect(rows.some(row => row.elapsedSec === initiallySkipped)).toBe(false);
    expect(summarizeMetrics(points).heartRate.mean).toBeCloseTo(
      100 + 100 / 4000
    );
    expect(summarizeMetrics(rows).heartRate.mean).toBe(100);
  });

  it("normalizes each metric's numeric range independently, without ranking or reversing pace", () => {
    const points = normalizeTimeSeries([
      { elapsedSec: 0, paceSecPerKm: 200, heartRate: 100, altitudeM: -20 },
      { elapsedSec: 1, paceSecPerKm: 300, heartRate: 150, altitudeM: -10 },
      { elapsedSec: 2, paceSecPerKm: 400, heartRate: 200, altitudeM: 0 },
    ]);
    const rows = display(
      points,
      ["pace", "heartRate", "altitude"],
      "time",
      true
    );
    expect(rows.map(point => point.plot.pace)).toEqual([0, 50, 100]);
    expect(rows.map(point => point.plot.heartRate)).toEqual([0, 50, 100]);
    expect(rows.map(point => point.plot.altitude)).toEqual([0, 50, 100]);
    expect(rows[0].paceSecPerKm).toBe(200);
    expect(rows[0].altitudeM).toBe(-20);
    expect(
      normalizeOverlayValue(null, { min: 0, max: 100, count: 2 })
    ).toBeNull();
    expect(normalizeOverlayValue(5, { min: 5, max: 5, count: 3 })).toBe(50);
  });

  it("preserves negative altitude domains and correct pace carry rounding", () => {
    expect(
      rawMetricDomain("altitude", { min: -50, max: -20, count: 2 })[0]
    ).toBeLessThan(-50);
    expect(
      rawMetricDomain("pace", { min: 299.6, max: 301, count: 2 })[0]
    ).toBeGreaterThan(0);
    expect(formatMetricValue("pace", 299.6)).toBe("05:00 /km");
    expect(formatElapsed(299.6)).toBe("05:00");
    expect(formatMetricValue("pace", null)).toBe("—");
    expect(formatMetricValue("altitude", -5.5)).toBe("-5.5 m");
  });

  it("never carries unmeasured distance forward and retains a non-measurement gap", () => {
    const points = normalizeTimeSeries([
      { elapsedSec: 0, distanceKm: 0, heartRate: 100 },
      { elapsedSec: 1, heartRate: 110 },
      { elapsedSec: 2, distanceKm: 0.02, heartRate: 120 },
    ]);
    const rows = display(points, ["heartRate"], "distance");
    expect(
      rows.filter(row => !row.gapMarker).map(row => row.axisValue)
    ).toEqual([0, 0.02]);
    expect(
      rows.filter(row => !row.gapMarker).map(row => row.elapsedSec)
    ).toEqual([0, 2]);
    expect(rows.find(row => row.gapMarker)?.plot.heartRate).toBeNull();
    expect(summarizeMetrics(points).heartRate.count).toBe(3);
  });

  it("retains sparse metric endpoints under the strict display budget", () => {
    const source = Array.from({ length: 5000 }, (_, elapsedSec) => ({
      elapsedSec,
      paceSecPerKm: 300,
      heartRate: elapsedSec === 173 || elapsedSec === 4872 ? 150 : undefined,
      altitudeM: elapsedSec === 214 || elapsedSec === 4333 ? -10 : undefined,
    }));
    const points = normalizeTimeSeries(source);
    const rows = display(points, ["pace", "heartRate", "altitude"]);
    expect(rows.length).toBeLessThanOrEqual(720);
    for (const elapsedSec of [0, 173, 214, 4333, 4872, 4999])
      expect(
        rows.some(row => !row.gapMarker && row.elapsedSec === elapsedSec)
      ).toBe(true);
  });

  it("protects every missing gap from becoming a sampled false connection", () => {
    const points = normalizeTimeSeries(
      Array.from({ length: 12000 }, (_, elapsedSec) => ({
        elapsedSec,
        paceSecPerKm: elapsedSec % 37 === 0 ? undefined : 300,
        heartRate: 150,
        power: elapsedSec % 43 === 0 ? undefined : 200,
      }))
    );
    const rows = display(points, ["pace", "heartRate", "power"]);
    expect(rows.length).toBeLessThanOrEqual(720);
    for (const metric of ["pace", "power"] as const) {
      let previous: (typeof rows)[number] | undefined;
      for (const row of rows) {
        if (row.plot[metric] === null) {
          previous = undefined;
          continue;
        }
        if (previous) {
          const between = points.filter(
            point =>
              point.elapsedSec > previous!.elapsedSec &&
              point.elapsedSec < row.elapsedSec
          );
          expect(
            between.every(point => getMetricValue(point, metric) !== null)
          ).toBe(true);
        }
        previous = row;
      }
    }
    expect(rows.some(row => row.gapMarker)).toBe(true);
  });

  it("handles empty sources and explicit nulls without fabricating values", () => {
    expect(display([])).toEqual([]);
    expect(fullElapsedRange([])).toEqual([0, 0]);
    const rows = display(
      normalizeTimeSeries([
        { elapsedSec: 0, paceSecPerKm: null },
        { elapsedSec: 1, paceSecPerKm: 300 },
        { elapsedSec: 2, paceSecPerKm: null },
      ])
    );
    expect(rows.map(row => row.plot.pace)).toEqual([null, 300, null]);
  });
});

let root: Root;
let container: HTMLDivElement;
const source = [
  {
    elapsedSec: 0,
    distanceKm: 0,
    paceSecPerKm: 300,
    heartRate: 100,
    altitudeM: -20,
    timestamp: "2026-11-30T00:00:00Z",
    latitude: 22.3,
    longitude: 114.2,
  },
  { elapsedSec: 10, paceSecPerKm: 330, heartRate: 150, altitudeM: -10 },
  {
    elapsedSec: 20,
    distanceKm: 0.1,
    paceSecPerKm: 360,
    heartRate: 200,
    altitudeM: 0,
  },
];
function render(samples: Array<Record<string, unknown>> = source) {
  state.axes = [];
  state.lines = [];
  act(() =>
    root.render(
      React.createElement(GarminTimeSeriesChart, {
        timeSeries: samples,
        runLabel: "Test run",
      })
    )
  );
}
function button(label: string) {
  const result = container.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`
  );
  if (!result) throw new Error(`Missing button ${label}`);
  return result;
}
function click(label: string) {
  state.axes = [];
  state.lines = [];
  act(() => button(label).click());
}
function numberInput(index: number, value: string) {
  const input = container.querySelectorAll<HTMLInputElement>(
    'input[type="number"]'
  )[index];
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  state.language = "zh";
  state.tooltipPoint = null;
  state.brush = null;
  state.routeSource = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Garmin chart interactive controls", () => {
  it("supports actual zh i18n, independent labeled raw axes and metric toggle-off", () => {
    render();
    expect(button("以時間作橫軸").getAttribute("aria-pressed")).toBe("true");
    expect(state.axes.map(axis => axis.yAxisId)).toEqual(["pace", "heartRate"]);
    expect(state.axes[0].reversed).toBe(true);
    expect(state.axes[1].reversed).toBe(false);
    expect(state.axes[0].label.value).toContain("min/km");
    expect(state.axes[1].label.value).toContain("bpm");
    expect(state.lines.every(line => line.connectNulls === false)).toBe(true);
    click("疊加 心率");
    expect(button("疊加 心率").getAttribute("aria-pressed")).toBe("false");
    expect(state.axes.map(axis => axis.yAxisId)).toEqual(["pace"]);
  });

  it("shows sparse endpoint dots without connecting missing readings", () => {
    const sparse = [
      { elapsedSec: 0, heartRate: 100 },
      { elapsedSec: 1 },
      { elapsedSec: 2, heartRate: 150 },
    ];
    render(sparse);
    const line = state.lines.find(line => line.yAxisId === "heartRate");
    const first = line.dot({
      cx: 0,
      cy: 100,
      index: 0,
      payload: state.data[0],
    });
    const missing = line.dot({
      cx: 10,
      cy: 50,
      index: 1,
      payload: state.data[1],
    });
    const last = line.dot({ cx: 20, cy: 0, index: 2, payload: state.data[2] });
    expect(first.type).toBe("circle");
    expect(missing.type).toBe("g");
    expect(last.type).toBe("circle");
    expect(line.connectNulls).toBe(false);
  });

  it("keeps full-resolution summary when metric readings have no measured distance", () => {
    const onlyUnmeasured = [
      { elapsedSec: 0, distanceKm: 0 },
      { elapsedSec: 10, heartRate: 123 },
      { elapsedSec: 20, distanceKm: 1 },
    ];
    render(onlyUnmeasured);
    click("以距離作橫軸");
    expect(container.textContent).toContain("所選區間未有可繪製");
    expect(
      container.querySelector('[data-metric-summary="heartRate"]')?.textContent
    ).toContain("123 bpm");
    expect(state.routeSource).toBe(onlyUnmeasured);
  });

  it("switches three metrics to normalized mode but keeps summaries and tooltips in raw units", () => {
    render();
    click("疊加 海拔");
    expect(state.axes).toHaveLength(1);
    expect(state.axes[0].yAxisId).toBe("normalized");
    expect(state.axes[0].domain).toEqual([0, 100]);
    expect(state.axes[0].reversed).toBeUndefined();
    expect(state.data[0].plot.pace).toBe(0);
    expect(container.textContent).toContain("不是表現排名");
    expect(
      container.querySelector('[data-metric-summary="pace"]')?.textContent
    ).toContain("05:30 /km");
    expect(
      container.querySelector('[data-metric-summary="altitude"]')?.textContent
    ).toContain("-10.0 m");
    state.tooltipPoint = state.data[0];
    render();
    expect(container.textContent).toContain("香港記錄時間08:00:00");
    expect(container.textContent).toContain("配速05:00 /km");
    expect(container.textContent).toContain("海拔-20.0 m");
  });

  it("numeric bounds filter inclusive full raw samples, survive distance switch and reset", () => {
    render();
    numberInput(0, "10");
    expect(
      container.querySelector('[data-metric-summary="heartRate"]')?.textContent
    ).toContain("175 bpm");
    expect(
      state.data
        .filter((point: any) => !point.gapMarker)
        .map((point: any) => point.elapsedSec)
    ).toEqual([10, 20]);
    expect(state.routeSource).toBe(source);
    click("以距離作橫軸");
    expect(container.textContent).toContain("此區間排除 1 筆未量測距離");
    expect(
      container.querySelector('[data-metric-summary="heartRate"]')?.textContent
    ).toContain("175 bpm");
    expect(
      container.querySelectorAll<HTMLInputElement>('input[type="number"]')[0]
        .value
    ).toBe("10");
    expect(state.routeSource).toBe(source);
    click("重設至完整跑步範圍");
    expect(
      container.querySelectorAll<HTMLInputElement>('input[type="number"]')[0]
        .value
    ).toBe("0");
    expect(
      container.querySelector('[data-metric-summary="heartRate"]')?.textContent
    ).toContain("150 bpm");
    expect(button("以距離作橫軸").getAttribute("aria-pressed")).toBe("true");
  });

  it("Brush changes selected elapsed bounds and numeric inputs provide the same selection", () => {
    render();
    act(() => state.brush.onChange({ startIndex: 1, endIndex: 2 }));
    expect(
      container.querySelectorAll<HTMLInputElement>('input[type="number"]')[0]
        .value
    ).toBe("10");
    expect(
      container.querySelector('[data-metric-summary="heartRate"]')?.textContent
    ).toContain("175 bpm");
    numberInput(1, "10");
    expect(
      container.querySelector('[data-metric-summary="heartRate"]')?.textContent
    ).toContain("150 bpm");
    expect(state.routeSource).toBe(source);
    click("重設至完整跑步範圍");
    expect(state.brush.startIndex).toBe(0);
    expect(state.brush.endIndex).toBe(2);
  });

  it("handles deselect-all honestly, disables unavailable distance and resets on new source", () => {
    const noDistance = source.map(({ distanceKm, ...rest }) => rest);
    render(noDistance);
    expect(button("以距離作橫軸").disabled).toBe(true);
    expect(button("以時間作橫軸").getAttribute("aria-pressed")).toBe("true");
    numberInput(0, "10");
    render(source);
    expect(
      container.querySelectorAll<HTMLInputElement>('input[type="number"]')[0]
        .value
    ).toBe("0");
    click("疊加 配速");
    click("疊加 心率");
    expect(container.textContent).toContain("選擇一項或多項指標");
    expect(state.routeSource).toBe(source);
  });

  it("renders accessible English controls, raw-unit explanations and full-route source in empty chart", () => {
    state.language = "en";
    render();
    expect(button("Overlay Pace").getAttribute("aria-pressed")).toBe("true");
    expect(button("Use time axis").getAttribute("aria-pressed")).toBe("true");
    expect(container.textContent).toContain("Arithmetic sample mean");
    expect(container.querySelector("label")?.textContent).toContain(
      "Start seconds (inclusive)"
    );
    const invalid = [{ elapsedSec: "bad", latitude: 22.3, longitude: 114.2 }];
    render(invalid);
    expect(container.textContent).toContain("No usable time-series data");
    expect(state.routeSource).toBe(invalid);
  });
});
