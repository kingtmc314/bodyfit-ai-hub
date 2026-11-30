// @vitest-environment jsdom
import React, { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  createRunningMotionController,
  useRunningMotion,
} from "../client/src/hooks/useRunningMotion";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../client/src/components/ui/tabs";
import RunningAnalyticsStudio from "../client/src/components/RunningAnalyticsStudio";
import GarminTimeSeriesChart from "../client/src/components/GarminTimeSeriesChart";

const charts = vi.hoisted(() => ({
  data: [] as any[],
  brush: null as any,
  mounts: 0,
  unmounts: 0,
  routeSource: null as unknown,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ i18n: { language: "zh", resolvedLanguage: "zh" } }),
}));
vi.mock("../client/src/lib/hkTime", async importOriginal => ({
  ...(await importOriginal<typeof import("../client/src/lib/hkTime")>()),
  todayHKString: () => "2026-11-30",
}));
vi.mock("../client/src/components/GarminRouteAnalysis", async () => {
  const { memo } = await import("react");
  return {
    default: memo(({ timeSeries }: any) => {
      charts.routeSource = timeSeries;
      return null;
    }),
  };
});
vi.mock("recharts", async () => {
  const R = await import("react");
  const Context = R.createContext<any[]>([]);
  const Chart = ({ data, children }: any) => {
    R.useEffect(() => {
      charts.mounts++;
      return () => {
        charts.unmounts++;
      };
    }, []);
    if (
      R.Children.toArray(children).some(
        (child: any) => child.type?.displayName === "MotionTestLine"
      )
    )
      charts.data = data;
    return R.createElement(
      Context.Provider,
      { value: data },
      R.createElement("div", { "data-mock-chart": true }, children)
    );
  };
  const Empty = () => null;
  return {
    ResponsiveContainer: ({ children }: { children?: ReactNode }) =>
      R.createElement("div", null, children),
    ComposedChart: Chart,
    BarChart: Chart,
    CartesianGrid: Empty,
    XAxis: Empty,
    YAxis: Empty,
    Tooltip: Empty,
    Line: Object.assign(
      ({ dataKey, isAnimationActive }: any) => {
        const data = R.useContext(Context);
        return R.createElement(
          "output",
          {
            "data-line": dataKey,
            "data-series-motion": String(isAnimationActive),
          },
          JSON.stringify(data)
        );
      },
      { displayName: "MotionTestLine" }
    ),
    Bar: ({ dataKey, isAnimationActive }: any) => {
      const data = R.useContext(Context);
      return R.createElement(
        "output",
        {
          "data-bar": dataKey,
          "data-series-motion": String(isAnimationActive),
        },
        JSON.stringify(data)
      );
    },
    Brush: (props: any) => {
      charts.brush = props;
      return R.createElement(
        "button",
        {
          "data-mock-brush": true,
          "data-start": props.startIndex,
          "data-end": props.endIndex,
          onClick: () => props.onChange({ startIndex: 1, endIndex: 2 }),
        },
        "Brush"
      );
    },
  };
});

type MockAnimation = {
  id: string;
  onfinish: (() => void) | null;
  oncancel: (() => void) | null;
  cancel: ReturnType<typeof vi.fn>;
  target: HTMLElement;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
};
let root: Root;
let host: HTMLDivElement;
let animations: MockAnimation[];
let preferenceListeners: Set<() => void>;
let preference: {
  matches: boolean;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};
let animate: ReturnType<typeof vi.fn>;
let rect: DOMRect;
let observerCallback: IntersectionObserverCallback;
let observerDisconnect: ReturnType<typeof vi.fn>;
let observerUnobserve: ReturnType<typeof vi.fn>;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  animations = [];
  charts.mounts = 0;
  charts.unmounts = 0;
  charts.data = [];
  charts.routeSource = null;
  preferenceListeners = new Set();
  preference = {
    matches: false,
    addEventListener: vi.fn((_type, listener) =>
      preferenceListeners.add(listener)
    ),
    removeEventListener: vi.fn((_type, listener) =>
      preferenceListeners.delete(listener)
    ),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => preference)
  );
  observerDisconnect = vi.fn();
  observerUnobserve = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        observerCallback = callback;
      }
      observe = vi.fn();
      unobserve = observerUnobserve;
      disconnect = observerDisconnect;
    }
  );
  rect = {
    x: 0,
    y: 20,
    top: 20,
    left: 0,
    right: 600,
    bottom: 320,
    width: 600,
    height: 300,
    toJSON: () => ({}),
  } as DOMRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => rect
  );
  animate = vi.fn(function (
    this: HTMLElement,
    frames: Keyframe[],
    options: KeyframeAnimationOptions
  ) {
    const animation: MockAnimation = {
      id: "",
      onfinish: null,
      oncancel: null,
      cancel: vi.fn(),
      target: this,
      frames,
      options,
    };
    animations.push(animation);
    return animation;
  });
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    value: animate,
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const render = async (element: ReactNode) => {
  await act(async () => root.render(element));
};
const node = (selector: string) => {
  const result = host.querySelector<HTMLElement>(selector);
  if (!result) throw new Error(`Missing ${selector}`);
  return result;
};
const testId = (id: string) => `[data-testid="${id}"]`;
const pointerClick = async (element: HTMLElement) => {
  await act(async () => {
    element.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0 })
    );
    element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, detail: 1 })
    );
  });
};
const key = (element: HTMLElement, value = "Enter") =>
  element.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, key: value })
  );
const reduce = (value: boolean) => {
  preference.matches = value;
  for (const listener of Array.from(preferenceListeners)) listener();
};

function Harness({
  source = "same",
  tick = 0,
}: {
  source?: string;
  tick?: number;
}) {
  const [value, setValue] = useState(0);
  const ref = useRunningMotion<HTMLDivElement>(String(value), {
    selector: '[data-running-motion="chart"]',
    source,
  });
  return React.createElement(
    "div",
    { ref },
    React.createElement(
      "button",
      { onClick: () => setValue(n => n + 1) },
      "Change"
    ),
    React.createElement(
      "div",
      { "data-running-motion": "chart", "data-testid": "surface" },
      `${source}:${value}:${tick}`
    )
  );
}

const samples = Object.freeze([
  Object.freeze({
    elapsedSec: 0,
    distanceKm: 0,
    paceSecPerKm: 300,
    heartRate: 100,
    altitudeM: -20,
  }),
  Object.freeze({
    elapsedSec: 10,
    paceSecPerKm: 330,
    heartRate: 150,
    altitudeM: -10,
  }),
  Object.freeze({
    elapsedSec: 20,
    distanceKm: 0.1,
    paceSecPerKm: 360,
    heartRate: 200,
    altitudeM: 0,
  }),
]);
const raw = (id: number, date: string, distance: number) =>
  Object.freeze({
    id,
    date,
    distance_km: distance,
    running_type: "Easy",
    running_shoes: "Shoe A",
    average_pace: "5:30",
    average_heart_rate: 150,
  });
const logs = [
  raw(1, "2026-10-31", 4),
  raw(2, "2026-11-29", 8),
  raw(3, "2026-11-30", 10),
];

function SevenTabs() {
  const [tab, setTab] = useState("charts");
  const ref = useRunningMotion<HTMLDivElement>(tab, {
    selector: '[data-running-tab][data-state="active"]',
    afterPresence: true,
  });
  const names = [
    "charts",
    "log",
    "shoes",
    "races",
    "garmin-health",
    "ai",
    "lab",
  ];
  return React.createElement(
    "div",
    { ref },
    React.createElement(
      Tabs,
      { value: tab, onValueChange: setTab },
      React.createElement(
        TabsList,
        null,
        names.map(value =>
          React.createElement(TabsTrigger, { key: value, value }, value)
        )
      ),
      names.map(value =>
        React.createElement(
          TabsContent,
          {
            key: value,
            value,
            "data-running-tab": value,
            "data-running-motion": "tab",
          } as any,
          value
        )
      )
    )
  );
}

describe("Running native motion policy and cleanup", () => {
  it("starts only on deliberate pointer state change; hover, clock and same-token renders are silent", async () => {
    await render(React.createElement(Harness));
    expect(animate).not.toHaveBeenCalled();
    const surface = node(testId("surface"));
    await pointerClick(node("button"));
    expect(surface.textContent).toBe("same:1:0");
    expect(surface.dataset.motionState).toBe("running");
    expect(animations[0].frames).toEqual([
      { opacity: "0.88", transform: "translateY(5px)" },
      { opacity: "1", transform: "translateY(0px)" },
    ]);
    expect(animations[0].options).toEqual({
      duration: 210,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      fill: "none",
    });
    expect(animations[0].id).toBe("bodyfit-running-motion");
    await act(async () =>
      surface.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }))
    );
    await render(React.createElement(Harness, { tick: 1 }));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(node(testId("surface"))).toBe(surface);
  });

  it("keyboard and detail=0 assistive clicks cancel motion and apply changes immediately", async () => {
    await render(React.createElement(Harness));
    await pointerClick(node("button"));
    await act(async () => {
      key(node("button"));
      node("button").click();
    });
    expect(animations[0].cancel).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(node(testId("surface")).textContent).toBe("same:2:0");
    expect(node(testId("surface")).dataset.motionReason).toBe("keyboard");
    await pointerClick(node("button"));
    await act(async () => node("button").click());
    expect(animate).toHaveBeenCalledTimes(2);
    expect(animations[1].cancel).toHaveBeenCalledOnce();
  });

  it("gates the initial reduced preference and cancels synchronously when preference changes live", async () => {
    reduce(true);
    await render(React.createElement(Harness));
    await pointerClick(node("button"));
    expect(animate).not.toHaveBeenCalled();
    expect(node(testId("surface")).textContent).toBe("same:1:0");
    reduce(false);
    await pointerClick(node("button"));
    expect(animate).toHaveBeenCalledOnce();
    reduce(true);
    expect(animations[0].cancel).toHaveBeenCalledOnce();
    expect(node(testId("surface")).dataset.motionReason).toBe("reduced-motion");
    reduce(false);
    expect(animate).toHaveBeenCalledOnce();
    await act(async () => root.unmount());
    expect(preferenceListeners.size).toBe(0);
  });

  it("replaces rapid animations from the current pose and rejects stale finish callbacks without changing the DOM", async () => {
    await render(React.createElement(Harness));
    const surface = node(testId("surface"));
    await pointerClick(node("button"));
    const staleFinish = animations[0].onfinish!;
    const getComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation(element =>
      element === surface
        ? ({
            opacity: "0.94",
            transform: "matrix(1, 0, 0, 1, 0, 2)",
          } as CSSStyleDeclaration)
        : getComputedStyle(element)
    );
    await pointerClick(node("button"));
    expect(animations[0].cancel).toHaveBeenCalledOnce();
    expect(animations[1].frames[0]).toEqual({
      opacity: "0.94",
      transform: "matrix(1, 0, 0, 1, 0, 2)",
    });
    staleFinish();
    expect(surface.dataset.motionState).toBe("running");
    expect(surface.textContent).toBe("same:2:0");
    expect(host.querySelectorAll(testId("surface"))).toHaveLength(1);
    animations[1].onfinish!();
    expect(surface.dataset.motionState).toBe("idle");
    expect(surface.getAttribute("style")).toBeNull();
  });

  it("source updates cancel rather than animate progressive pages; unmount releases animations and observers", async () => {
    await render(React.createElement(Harness));
    await pointerClick(node("button"));
    await render(React.createElement(Harness, { source: "next-page" }));
    expect(animate).toHaveBeenCalledOnce();
    expect(animations[0].cancel).toHaveBeenCalledOnce();
    expect(node(testId("surface")).dataset.motionReason).toBe("source-change");
    await pointerClick(node("button"));
    await act(async () => root.unmount());
    expect(animations[1].cancel).toHaveBeenCalledOnce();
    expect(observerDisconnect).toHaveBeenCalled();
    expect(preferenceListeners.size).toBe(0);
  });

  it("cancels pending presence frames for rapid changes, keyboard, live reduction, and dispose", () => {
    const queued = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {
      queued.set(++frameId, callback);
      return frameId;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => {
      queued.delete(id);
    });
    const controller = createRunningMotionController(host);
    const old = vi.fn();
    const latest = vi.fn();
    host.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    controller.afterPresence(old);
    controller.afterPresence(latest);
    expect(queued.size).toBe(1);
    key(host);
    expect(queued.size).toBe(0);
    expect(old).not.toHaveBeenCalled();
    expect(latest).not.toHaveBeenCalled();
    controller.afterPresence(latest);
    expect(latest).toHaveBeenCalledOnce();
    expect(queued.size).toBe(0);
    host.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    controller.afterPresence(old);
    reduce(true);
    expect(queued.size).toBe(0);
    reduce(false);
    controller.afterPresence(old);
    controller.dispose();
    expect(queued.size).toBe(0);
    expect(old).not.toHaveBeenCalled();
  });

  it("skips hidden/offscreen targets and cancels when scrolling away or leaving the viewport", () => {
    const surface = document.createElement("div");
    host.appendChild(surface);
    const controller = createRunningMotionController(host);
    host.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    surface.hidden = true;
    controller.enter([surface]);
    expect(animate).not.toHaveBeenCalled();
    surface.hidden = false;
    controller.enter([surface]);
    observerCallback(
      [{ target: surface, isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver
    );
    expect(animations[0].cancel).toHaveBeenCalledOnce();
    controller.enter([surface]);
    rect = { ...rect, top: 2000, bottom: 2300 } as DOMRect;
    document.dispatchEvent(new Event("scroll"));
    expect(animations[1].cancel).toHaveBeenCalledOnce();
    expect(surface.dataset.motionReason).toBe("offscreen");
    controller.enter([surface]);
    expect(animate).toHaveBeenCalledTimes(2);
    controller.dispose();
    expect(observerUnobserve).toHaveBeenCalledWith(surface);
  });

  it("leaves fully visible unstyled content when WAAPI is absent or throws", async () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    await render(React.createElement(Harness));
    await pointerClick(node("button"));
    expect(node(testId("surface")).textContent).toBe("same:1:0");
    expect(node(testId("surface")).getAttribute("style")).toBeNull();
    expect(node(testId("surface")).dataset.motionReason).toBe("unavailable");
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      value: () => {
        throw new Error("unsupported");
      },
    });
    await pointerClick(node("button"));
    expect(node(testId("surface")).textContent).toBe("same:2:0");
    expect(node(testId("surface")).dataset.motionReason).toBe("unavailable");
  });

  it("animates all seven real Radix tab entries without exit layers; keyboard switches are immediate", async () => {
    await render(React.createElement(SevenTabs));
    for (const name of [
      "log",
      "shoes",
      "races",
      "garmin-health",
      "ai",
      "lab",
      "charts",
    ]) {
      await pointerClick(
        Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]')).find(
          element => element.textContent === name
        )!
      );
      await act(async () => {
        await new Promise(resolve => requestAnimationFrame(resolve));
      });
      expect(node(`[data-running-tab="${name}"]`).dataset.motionState).toBe(
        "running"
      );
      expect(
        host.querySelectorAll('[role="tabpanel"][data-state="active"]')
      ).toHaveLength(1);
    }
    expect(animate).toHaveBeenCalledTimes(7);
    const logTab = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]')
    ).find(element => element.textContent === "log")!;
    await act(async () => {
      key(logTab);
    });
    expect(node('[data-running-tab="log"]').dataset.motionReason).toBe(
      "keyboard"
    );
    expect(animate).toHaveBeenCalledTimes(7);
    expect(animations[6].cancel).toHaveBeenCalledOnce();
    const source = readFileSync("client/src/pages/Running.tsx", "utf8");
    expect(source.match(/data-running-tab=/g)).toHaveLength(7);
    expect(source).toContain(
      "selector: '[data-running-tab][data-state=\"active\"]'"
    );
  });
});

describe("Motion leaves analytics data and FIT range/Brush state intact", () => {
  it("cohort pointer filters update values immediately, overlays preserve Brush and chart identity, pages/hover never replay", async () => {
    const onOpenRun = vi.fn();
    const props = { logs, isZh: true, total: 3, onOpenRun };
    await render(React.createElement(RunningAnalyticsStudio, props));
    const trend = node(testId("analytics-plot-trend"));
    await pointerClick(node(testId("analytics-month-2026-11")));
    expect(
      node(testId("analytics-selected-count")).textContent?.replace(/\s/g, "")
    ).toBe("2/3");
    expect(node(testId("analytics-summary")).textContent).toContain("18 km");
    expect(charts.data.map(run => run.id)).toEqual([2, 3]);
    expect(trend.dataset.motionState).toBe("running");
    const mounts = charts.mounts;
    await pointerClick(node("[data-mock-brush]"));
    const brushRange = [
      node("[data-mock-brush]").dataset.start,
      node("[data-mock-brush]").dataset.end,
    ];
    await pointerClick(node(testId("analytics-toggle-heartRate")));
    expect([
      node("[data-mock-brush]").dataset.start,
      node("[data-mock-brush]").dataset.end,
    ]).toEqual(brushRange);
    expect(node(testId("analytics-plot-trend"))).toBe(trend);
    expect(charts.mounts).toBe(mounts);
    expect(host.querySelectorAll('[data-series-motion="true"]')).toHaveLength(
      0
    );
    const animationCount = animate.mock.calls.length;
    await act(async () =>
      trend.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }))
    );
    await render(
      React.createElement(RunningAnalyticsStudio, {
        ...props,
        logs: [...logs, raw(4, "2026-11-30", 2)],
        total: 4,
      })
    );
    expect(animate.mock.calls.length).toBe(animationCount);
    await act(async () => {
      key(node(testId("analytics-reset")));
      node(testId("analytics-reset")).click();
    });
    expect(
      node(testId("analytics-selected-count")).textContent?.replace(/\s/g, "")
    ).toBe("4/4");
    expect(animate.mock.calls.length).toBe(animationCount);
    expect(onOpenRun).not.toHaveBeenCalled();
  });

  it("a genuinely new FIT source resets its range without replaying motion from the last pointer action", async () => {
    const source = samples as unknown as Array<Record<string, unknown>>;
    await render(
      React.createElement(GarminTimeSeriesChart, { timeSeries: source })
    );
    await pointerClick(node("[data-mock-brush]"));
    const before = animate.mock.calls.length;
    expect(node(testId("garmin-segment-stats")).dataset.rangeStart).toBe("10");
    const nextSource = source.map(sample => ({ ...sample }));
    await render(
      React.createElement(GarminTimeSeriesChart, { timeSeries: nextSource })
    );
    expect(node(testId("garmin-segment-stats")).dataset.rangeStart).toBe("0");
    expect(node(testId("garmin-segment-stats")).dataset.rangeEnd).toBe("20");
    expect(animate.mock.calls.length).toBe(before);
    expect(charts.routeSource).toBe(nextSource);
    await pointerClick(node(testId("garmin-axis-distance")));
    expect(animate.mock.calls.length).toBe(before + 1);
  });

  it("FIT axis/overlay motion preserves inclusive raw stats, range inputs, Brush, route source and chart instances", async () => {
    const source = samples as unknown as Array<Record<string, unknown>>;
    const snapshot = JSON.stringify(source);
    await render(
      React.createElement(GarminTimeSeriesChart, { timeSeries: source })
    );
    await pointerClick(node("[data-mock-brush]"));
    const plot = node(testId("garmin-time-series-plot"));
    const stats = node(testId("garmin-segment-stats"));
    const counts = charts.mounts;
    const brushRange = [charts.brush.startIndex, charts.brush.endIndex];
    expect(stats.dataset.rangeStart).toBe("10");
    expect(stats.dataset.rangeEnd).toBe("20");
    expect(node('[data-metric-summary="heartRate"]').textContent).toContain(
      "175 bpm"
    );
    await pointerClick(node(testId("garmin-axis-distance")));
    expect(stats.dataset.rangeStart).toBe("10");
    expect(node('input[type="number"]')).toHaveProperty("value", "10");
    expect(
      charts.data
        .filter(point => !point.gapMarker)
        .map(point => point.elapsedSec)
    ).toEqual([20]);
    expect(node('[data-metric-summary="heartRate"]').textContent).toContain(
      "175 bpm"
    );
    await pointerClick(node(testId("garmin-toggle-altitude")));
    expect(stats.dataset.rangeStart).toBe("10");
    expect([charts.brush.startIndex, charts.brush.endIndex]).toEqual(
      brushRange
    );
    expect(charts.routeSource).toBe(source);
    expect(charts.mounts).toBe(counts);
    expect(node(testId("garmin-time-series-plot"))).toBe(plot);
    expect(JSON.stringify(source)).toBe(snapshot);
    expect(host.querySelectorAll('[data-series-motion="true"]')).toHaveLength(
      0
    );
    const before = animate.mock.calls.length;
    await render(
      React.createElement(GarminTimeSeriesChart, {
        timeSeries: source,
        runLabel: "Countdown update",
      })
    );
    expect(animate.mock.calls.length).toBe(before);
    await act(async () => {
      key(node(testId("garmin-axis-time")));
      node(testId("garmin-axis-time")).click();
    });
    expect(animate.mock.calls.length).toBe(before);
    expect(
      charts.data
        .filter(point => !point.gapMarker)
        .map(point => point.elapsedSec)
    ).toEqual([10, 20]);
    expect(stats.dataset.rangeStart).toBe("10");
    expect(charts.routeSource).toBe(source);
    reduce(true);
    await pointerClick(node(testId("garmin-range-reset")));
    expect(stats.dataset.rangeStart).toBe("0");
    expect(stats.dataset.rangeEnd).toBe("20");
    expect(node('[data-metric-summary="heartRate"]').textContent).toContain(
      "150 bpm"
    );
    expect(animate.mock.calls.length).toBe(before);
  });
});
