// @vitest-environment jsdom
import React, { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RunningAnalyticsStudio, {
  type RunningAnalyticsStudioProps,
} from "../client/src/components/RunningAnalyticsStudio";
import type { AnalyticsRun, RawRun } from "../client/src/lib/runningAnalytics";

vi.mock("../client/src/lib/hkTime", async importOriginal => ({
  ...(await importOriginal<typeof import("../client/src/lib/hkTime")>()),
  todayHKString: () => "2026-11-30",
}));

/** Keep dataflow, event payload contracts, and the real component's dot callbacks.
 * Layout is mocked because jsdom has no measured SVG bounds; actual rendering is
 * independently exercised by the parent's browser QA. */
vi.mock("recharts", async () => {
  const R = await import("react");
  const DataContext = R.createContext<Array<Record<string, unknown>>>([]);
  const Chart = ({
    data,
    children,
  }: {
    data?: Array<Record<string, unknown>>;
    children?: ReactNode;
  }) =>
    R.createElement(
      DataContext.Provider,
      { value: data ?? [] },
      R.createElement("div", { "data-mock-chart": true }, children)
    );
  const Wrap = ({ children }: { children?: ReactNode }) =>
    R.createElement("div", null, children);
  const Empty = () => null;
  return {
    ResponsiveContainer: Wrap,
    ComposedChart: Chart,
    BarChart: Chart,
    CartesianGrid: Empty,
    XAxis: Empty,
    YAxis: ({
      yAxisId,
      label,
      tickFormatter,
    }: {
      yAxisId?: string;
      label?: { value?: string };
      tickFormatter?: (value: number) => string;
    }) =>
      R.createElement(
        "div",
        { "data-mock-axis": yAxisId },
        `${label?.value ?? ""} ${tickFormatter?.(330) ?? ""}`
      ),
    Tooltip: ({ content }: { content?: ReactNode }) => {
      const data = R.useContext(DataContext);
      return R.isValidElement<{
        active?: boolean;
        payload?: Array<{ payload: Record<string, unknown> }>;
      }>(content)
        ? R.cloneElement(content, {
            active: true,
            payload: data[0] ? [{ payload: data[0] }] : [],
          })
        : null;
    },
    Bar: ({
      dataKey,
      onClick,
    }: {
      dataKey: string;
      onClick?: (entry: unknown) => void;
    }) => {
      const data = R.useContext(DataContext);
      return R.createElement(
        "div",
        null,
        data.map((row, index) =>
          R.createElement(
            "button",
            {
              key: index,
              type: "button",
              "data-mock-bar": String(row.month ?? row.shoe ?? row.key),
              "data-mock-value": String(row[dataKey]),
              onClick: () => onClick?.({ payload: row }),
            },
            String(row.month ?? row.shoe ?? row.key)
          )
        )
      );
    },
    Line: ({
      dataKey,
      dot,
    }: {
      dataKey: string;
      dot?: (props: unknown) => ReactNode;
    }) => {
      const data = R.useContext(DataContext);
      return R.createElement(
        "svg",
        { "data-mock-line": dataKey },
        data.map((row, index) =>
          dot?.({
            cx: index * 10 + 5,
            cy: row[dataKey] === null ? undefined : 10,
            payload: row as unknown as AnalyticsRun,
            index,
          })
        )
      );
    },
    Brush: ({
      onChange,
      startIndex,
      endIndex,
    }: {
      onChange?: (range: { startIndex: number; endIndex: number }) => void;
      startIndex: number;
      endIndex: number;
    }) =>
      R.createElement(
        "button",
        {
          type: "button",
          "data-mock-brush": true,
          "data-start-index": startIndex,
          "data-end-index": endIndex,
          onClick: () => onChange?.({ startIndex: 1, endIndex: 2 }),
        },
        "Select middle dates"
      ),
  };
});

const raw = (id: number, overrides: RawRun = {}): RawRun => ({
  id,
  date: "2026-11-30",
  running_type: "Easy",
  route_type: "Road",
  running_shoes: "Shoe A",
  distance_km: 5,
  minutes: 30,
  average_pace: "6:00",
  average_heart_rate: 145,
  average_cadence: 170,
  ...overrides,
});
let root: Root;
let host: HTMLDivElement;
let onOpenRun: ReturnType<typeof vi.fn>;
let onShowRecords: ReturnType<typeof vi.fn>;
let props: RunningAnalyticsStudioProps;
beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  onOpenRun = vi.fn();
  onShowRecords = vi.fn();
  props = {
    logs: [
      raw(1, {
        date: "2026-10-31",
        distance_km: 4,
        running_shoes: "Shoe B",
        average_pace: "5:00",
        average_heart_rate: 120,
      }),
      raw(2, { distance_km: 8, average_pace: "5:30", average_heart_rate: 140 }),
      raw(3, {
        distance_km: 10,
        running_shoes: "Shoe B",
        average_pace: "6:30",
        average_heart_rate: 160,
      }),
      raw(4, {
        distance_km: 8,
        running_type: "Tempo",
        average_pace: "7:00",
        average_heart_rate: 180,
      }),
    ],
    isZh: true,
    total: 4,
    onOpenRun,
    onShowRecords,
  };
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.clearAllMocks();
});
const render = async () => {
  await act(async () =>
    root.render(React.createElement(RunningAnalyticsStudio, props))
  );
};
const node = (selector: string) => {
  const element = host.querySelector(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element as HTMLElement;
};
const testId = (id: string) => `[data-testid="${id}"]`;
const click = async (selector: string) => {
  await act(async () => {
    const element = node(selector);
    if (element instanceof HTMLButtonElement && element.disabled) return;
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};
const count = () =>
  node(testId("analytics-selected-count")).textContent?.replace(/\s/g, "");
const changeSelect = async (id: string, value: string) => {
  await act(async () => {
    const select = node(testId(id)) as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
const changeInput = async (id: string, value: string) => {
  await act(async () => {
    const input = node(testId(id)) as HTMLInputElement;
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("running analytics studio interactions", () => {
  it("labels clock-format pace axes and raw tooltips in min/km while numeric ranges stay s/km", async () => {
    props.logs = [raw(1, { average_pace: "5:30" })];
    props.total = 1;
    await render();
    expect(node('[data-mock-axis="pace"]').textContent).toContain(
      "配速 (min/km) 5:30"
    );
    expect(node(testId("analytics-trend")).textContent).toContain(
      "5:30 min/km"
    );
    await click(testId("analytics-advanced-toggle"));
    const metric = node(testId("analytics-range-metric")) as HTMLSelectElement;
    expect(metric.selectedOptions[0].textContent).toContain("s/km");
    expect(
      node(testId("analytics-metric-min")).closest("label")?.textContent
    ).toContain("s/km");
    expect(node(testId("analytics-advanced-filters")).textContent).toContain(
      "5:30 = 330"
    );
  });
  it("keeps advanced filters collapsed by default and opens them for custom dates without changing the cohort", async () => {
    await render();
    expect(node(testId("analytics-advanced-filters")).hidden).toBe(true);
    expect(
      node(testId("analytics-advanced-toggle")).getAttribute("aria-expanded")
    ).toBe("false");
    await click(testId("analytics-advanced-toggle"));
    expect(node(testId("analytics-advanced-filters")).hidden).toBe(false);
    expect(count()).toBe("4/4");
    await changeSelect("analytics-filter-type", "Tempo");
    await click(testId("analytics-advanced-toggle"));
    expect(node(testId("analytics-advanced-filters")).hidden).toBe(true);
    expect(node(testId("analytics-active-filters")).textContent).toContain(
      "Tempo"
    );
    expect(count()).toBe("1/4");
    await click(testId("analytics-preset-custom"));
    expect(node(testId("analytics-advanced-filters")).hidden).toBe(false);
    expect(
      node(testId("analytics-advanced-toggle")).getAttribute("aria-expanded")
    ).toBe("true");
    await click(testId("analytics-reset"));
    expect(node(testId("analytics-advanced-filters")).hidden).toBe(true);
    expect(count()).toBe("4/4");
  });
  it("labels partial/loading/error/unknown history instead of claiming complete history", async () => {
    props.total = 501;
    props.isLoading = true;
    await render();
    expect(count()).toBe("4/501");
    expect(node(testId("analytics-history-status")).textContent).toContain(
      "4 / 501"
    );
    expect(node(testId("analytics-history-status")).textContent).toContain(
      "正在載入歷史"
    );
    expect(node(testId("analytics-history-status")).textContent).not.toContain(
      "全部紀錄已載入"
    );
    props.isLoading = false;
    props.error = "offline";
    await render();
    expect(node(testId("analytics-history-status")).textContent).toContain(
      "歷史未完整"
    );
    expect(node('[role="alert"]').textContent).toContain("offline");
    props.error = undefined;
    props.total = undefined;
    await render();
    expect(node(testId("analytics-history-status")).textContent).toContain(
      "完整性未知"
    );
    expect(count()).toBe("4/?");
  });
  it("direct month, shoe and bin bar clicks intersect every chart, stats and actual raw callback", async () => {
    await render();
    await click(`${testId("analytics-monthly")} [data-mock-bar="2026-11"]`);
    expect(count()).toBe("3/4");
    await click(`${testId("analytics-shoes")} [data-mock-bar="Shoe A"]`);
    expect(count()).toBe("2/4");
    await click(
      `${testId("analytics-pace-distribution")} [data-mock-bar="5to6"]`
    );
    expect(count()).toBe("1/4");
    expect(node(testId("analytics-summary")).textContent).toContain("8 km");
    expect(
      node(
        `${testId("analytics-monthly")} [data-mock-bar="2026-11"]`
      ).getAttribute("data-mock-value")
    ).toBe("8");
    expect(
      node(
        `${testId("analytics-shoes")} [data-mock-bar="Shoe A"]`
      ).getAttribute("data-mock-value")
    ).toBe("8");
    expect(
      host.querySelectorAll('[data-mock-line="distance"] circle')
    ).toHaveLength(1);
    await click(testId("analytics-show-records"));
    expect(onShowRecords).toHaveBeenCalledWith([props.logs[1]]);
    expect(onShowRecords.mock.lastCall?.[0][0]).toBe(props.logs[1]);
    expect(node(testId("analytics-active-filters")).textContent).toContain(
      "5:00–<6:00"
    );
    await click(testId("analytics-reset"));
    expect(count()).toBe("4/4");
    expect(host.querySelector(testId("analytics-active-filters"))).toBeNull();
    expect(
      node(testId("analytics-preset-all")).getAttribute("aria-pressed")
    ).toBe("true");
  });
  it("distance and run-average HR bars use non-overlapping boundary bins", async () => {
    props.logs = [
      raw(1, { distance_km: 4.99, average_heart_rate: 139 }),
      raw(2, { distance_km: 5, average_heart_rate: 140 }),
      raw(3, { distance_km: 10, average_heart_rate: 160 }),
    ];
    props.total = 3;
    await render();
    await click(
      `${testId("analytics-distance-distribution")} [data-mock-bar="5to10"]`
    );
    expect(count()).toBe("1/3");
    await click(
      `${testId("analytics-heartRate-distribution")} [data-mock-bar="140to160"]`
    );
    await click(testId("analytics-show-records"));
    expect(onShowRecords).toHaveBeenCalledWith([props.logs[1]]);
    expect(
      node(testId("analytics-heartRate-distribution")).textContent
    ).toContain("不是心率區間停留時間");
    await click(testId("analytics-reset"));
    await click(testId("analytics-bin-distance-5to10"));
    expect(count()).toBe("1/3");
    await click(testId("analytics-bin-distance-5to10"));
    expect(count()).toBe("3/3");
  });
  it("Brush applies inclusive full-day bounds without reindexing its own source, and clears globally", async () => {
    props.logs = [
      raw(1, { date: "2026-11-27" }),
      raw(2, { date: "2026-11-28" }),
      raw(3, { date: "2026-11-29" }),
      raw(4, { date: "2026-11-29T18:00:00+08:00" }),
      raw(5),
    ];
    props.total = 5;
    await render();
    await click("[data-mock-brush]");
    expect(count()).toBe("3/5");
    expect(
      host.querySelectorAll('[data-mock-line="distance"] circle')
    ).toHaveLength(3);
    expect(node("[data-mock-brush]").getAttribute("data-start-index")).toBe(
      "1"
    );
    expect(node("[data-mock-brush]").getAttribute("data-end-index")).toBe("3");
    expect(
      node(
        `${testId("analytics-monthly")} [data-mock-bar="2026-11"]`
      ).getAttribute("data-mock-value")
    ).toBe("15");
    await click(testId("analytics-show-records"));
    expect(onShowRecords).toHaveBeenCalledWith(props.logs.slice(1, 4));
    await click(testId("analytics-brush-reset"));
    expect(count()).toBe("5/5");
    await click(testId("analytics-advanced-toggle"));
    await changeInput("analytics-date-from", "2026-11-28");
    await changeInput("analytics-date-to", "2026-11-29");
    expect(count()).toBe("3/5");
    expect(
      node(testId("analytics-preset-custom")).getAttribute("aria-pressed")
    ).toBe("true");
    await click(testId("analytics-reset"));
    expect(count()).toBe("5/5");
  });
  it("opens actual run point IDs and has equivalent keyboard-selectable run controls", async () => {
    await render();
    await click('[data-mock-line="distance"] circle');
    expect(onOpenRun).toHaveBeenCalledWith(1);
    await changeSelect("analytics-run-picker", "3");
    await click(testId("analytics-open-run"));
    expect(onOpenRun).toHaveBeenLastCalledWith(3);
    await click(testId("analytics-advanced-toggle"));
    await changeSelect("analytics-filter-type", "Tempo");
    expect(count()).toBe("1/4");
    expect(
      (node(testId("analytics-open-run")) as HTMLButtonElement).disabled
    ).toBe(true);
  });
  it("switches 1–2 raw axes to 3+ normalized overlays with independent ranges and honest gaps", async () => {
    props.logs = [
      raw(1, { average_heart_rate: null }),
      raw(2, { average_heart_rate: 150 }),
    ];
    props.total = 2;
    await render();
    expect(node(testId("analytics-scale-note")).textContent).toContain(
      "原始單位"
    );
    await click(testId("analytics-toggle-heartRate"));
    expect(node(testId("analytics-scale-note")).textContent).toContain(
      "獨立 0–100 正規化"
    );
    expect(node(testId("analytics-normalized-ranges")).textContent).toContain(
      "150 bpm → 150 bpm"
    );
    expect(
      host.querySelectorAll('[data-mock-line="heartRate"] circle')
    ).toHaveLength(1);
    await click(testId("analytics-toggle-distance"));
    expect(node(testId("analytics-scale-note")).textContent).toContain(
      "原始單位"
    );
    await click(testId("analytics-toggle-pace"));
    expect(
      (node(testId("analytics-toggle-heartRate")) as HTMLButtonElement).disabled
    ).toBe(true);
  });
  it("numeric ranges, presets, and accessible shoe/month chips reset to all supplied records", async () => {
    await render();
    await click(testId("analytics-preset-30"));
    expect(count()).toBe("3/4");
    await click(testId("analytics-advanced-toggle"));
    await changeSelect("analytics-range-metric", "pace");
    await changeInput("analytics-metric-min", "330");
    await changeInput("analytics-metric-max", "330");
    expect(count()).toBe("1/4");
    await click(testId("analytics-show-records"));
    expect(onShowRecords).toHaveBeenCalledWith([props.logs[1]]);
    await click(testId("analytics-reset"));
    await click(testId("analytics-month-2026-10"));
    expect(count()).toBe("1/4");
    await click(testId("analytics-month-2026-10"));
    expect(count()).toBe("4/4");
    const shoe = Array.from(
      host.querySelectorAll(testId("analytics-shoe-chip"))
    ).find(element =>
      element.textContent?.includes("Shoe A")
    ) as HTMLButtonElement;
    await act(async () => shoe.click());
    expect(count()).toBe("2/4");
    await click(testId("analytics-reset"));
    expect(count()).toBe("4/4");
  });
  it("empty and 501-run histories are never silently last-N truncated", async () => {
    props.logs = [];
    props.total = 0;
    await render();
    expect(count()).toBe("0/0");
    expect(
      (node(testId("analytics-show-records")) as HTMLButtonElement).disabled
    ).toBe(true);
    props.logs = Array.from({ length: 501 }, (_, index) =>
      raw(index + 1, { date: "2020-01-01" })
    );
    props.total = 501;
    await render();
    expect(count()).toBe("501/501");
    expect(
      host.querySelectorAll('[data-mock-line="distance"] circle')
    ).toHaveLength(501);
    await click(testId("analytics-show-records"));
    expect(onShowRecords.mock.lastCall?.[0]).toHaveLength(501);
  });
});
