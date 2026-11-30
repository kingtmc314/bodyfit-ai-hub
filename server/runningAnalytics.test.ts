import { describe, expect, it } from "vitest";
import {
  brushDateBounds,
  chronologicalRuns,
  datePresetBounds,
  defaultRunFilters,
  distribution,
  DISTANCE_BINS,
  filterRuns,
  formatMetric,
  formatPaceSeconds,
  HEART_RATE_BINS,
  inBin,
  metricRanges,
  monthlyDistance,
  normalizeMetric,
  normalizeRun,
  numericValue,
  parseRecordedPace,
  parseRunDate,
  PACE_BINS,
  recordedDurationSeconds,
  shoeComparison,
  summarizeRuns,
  trendRows,
  type RawRun,
} from "../client/src/lib/runningAnalytics";

const raw = (id: number, overrides: RawRun = {}): RawRun => ({
  id,
  date: "2026-11-30",
  running_type: "Easy",
  route_type: "Road",
  running_shoes: "Shoe A",
  distance_km: "5",
  hour: 0,
  minutes: 27,
  second: 30,
  average_pace: "5:30",
  average_heart_rate: 145,
  average_cadence: 172,
  ...overrides,
});
const runs = (...rows: RawRun[]) => rows.map(normalizeRun);
const today = "2026-11-30";

describe("running analytics numeric and pace semantics", () => {
  it("parses decimal-minute and mm:ss pace without prefix parsing", () => {
    expect(parseRecordedPace("5.5")).toBe(330);
    expect(parseRecordedPace(5.5)).toBe(330);
    expect(parseRecordedPace("05:30")).toBe(330);
    expect(parseRecordedPace("0:30")).toBe(30);
    for (const value of [
      null,
      undefined,
      "",
      " ",
      0,
      "0",
      -5,
      "5:60",
      "5:5",
      "5:30/km",
      "5abc",
      NaN,
      Infinity,
      true,
    ])
      expect(parseRecordedPace(value)).toBeNull();
  });
  it("rounds pace before dividing, never displaying 5:60", () => {
    expect(formatPaceSeconds(359.6)).toBe("6:00");
    expect(formatPaceSeconds(359.4)).toBe("5:59");
    expect(formatMetric(330, "pace")).toBe("5:30 min/km");
    expect(formatPaceSeconds(null)).toBe("—");
    expect(formatMetric(null, "heartRate")).toBe("—");
  });
  it("preserves temperature zero and negatives without inventing missing zeros", () => {
    const run = normalizeRun(
      raw(1, {
        distance_km: 0,
        average_heart_rate: "0",
        average_cadence: "",
        temperature: "-4.5",
        humidity: 0,
        max_cadence: -1,
      })
    );
    expect(run.metrics.distance).toBeNull();
    expect(run.metrics.heartRate).toBeNull();
    expect(run.metrics.cadence).toBeNull();
    expect(run.metrics.maxCadence).toBeNull();
    expect(run.metrics.temperature).toBe(-4.5);
    expect(run.metrics.humidity).toBe(0);
    expect(normalizeRun(raw(2, { temperature: 0 })).metrics.temperature).toBe(
      0
    );
    expect(
      normalizeRun(raw(3, { temperature: null })).metrics.temperature
    ).toBeNull();
    expect(normalizeRun(raw(4, { humidity: 101 })).metrics.humidity).toBeNull();
    for (const value of ["12km", [], true, null, "", "NaN"])
      expect(numericValue(value)).toBeNull();
  });
  it("only calculates recorded duration with at least one valid component", () => {
    expect(recordedDurationSeconds({ hour: 0, minutes: 27, second: 30 })).toBe(
      1650
    );
    expect(
      recordedDurationSeconds({ hour: null, minutes: 20, second: null })
    ).toBe(1200);
    expect(recordedDurationSeconds({})).toBeNull();
    expect(
      recordedDurationSeconds({ hour: 0, minutes: 0, second: 0 })
    ).toBeNull();
    expect(
      recordedDurationSeconds({ hour: "garbage", minutes: 20 })
    ).toBeNull();
    expect(recordedDurationSeconds({ minutes: -2 })).toBeNull();
  });
});

describe("Hong Kong run day semantics", () => {
  it("compares plain dates and UTC timestamps as the same HK day across midnight", () => {
    expect(parseRunDate("2026-11-30")?.day).toBe(today);
    expect(parseRunDate("2026-11-29T16:00:00Z")?.day).toBe(today);
    expect(parseRunDate("2026-11-29T15:59:59Z")?.day).toBe("2026-11-29");
    expect(parseRunDate("2026-11-30T23:59:59+08:00")?.day).toBe(today);
    expect(parseRunDate("2026-11-30 00:30:00")?.day).toBe(today);
    expect(parseRunDate(new Date("2026-11-29T16:00:00Z"))?.day).toBe(today);
    expect(parseRunDate(Date.parse("2026-11-29T16:00:00Z"))?.day).toBe(today);
    const selected = filterRuns(
      runs(
        raw(1),
        raw(2, { date: "2026-11-29T16:00:00Z" }),
        raw(3, { date: "2026-11-29T15:59:59Z" })
      ),
      { ...defaultRunFilters(), preset: "custom", from: today, to: today },
      today
    );
    expect(selected.map(run => run.id)).toEqual([1, 2]);
  });
  it("rejects invalid calendar dates rather than rolling over or assuming today", () => {
    for (const value of [
      "2026-02-30",
      "2026-13-01",
      "2026-11-00",
      "2026-11-30abc",
      "2026-02-30T00:00:00Z",
      null,
      undefined,
      "",
      new Date(NaN),
    ])
      expect(parseRunDate(value)).toBeNull();
    expect(parseRunDate("2024-02-29")?.day).toBe("2024-02-29");
    expect(
      filterRuns(runs(raw(1, { date: null })), defaultRunFilters(), today)
    ).toHaveLength(0);
    expect(
      filterRuns(
        runs(raw(1)),
        { ...defaultRunFilters(), preset: "custom", from: "2026-02-30" },
        today
      )
    ).toHaveLength(0);
  });
  it("has inclusive presets ending HK today and excludes future runs from all history", () => {
    expect(datePresetBounds("30", today)).toEqual({
      from: "2026-11-01",
      to: today,
    });
    expect(datePresetBounds("90", today)).toEqual({
      from: "2026-09-02",
      to: today,
    });
    expect(datePresetBounds("365", today)).toEqual({
      from: "2025-12-01",
      to: today,
    });
    expect(datePresetBounds("all", today)).toEqual({ from: "", to: today });
    expect(
      filterRuns(
        runs(raw(1, { date: "2020-01-01" }), raw(2, { date: "2026-12-01" })),
        defaultRunFilters(),
        today
      ).map(run => run.id)
    ).toEqual([1]);
  });
  it("preserves all runs on a single day with chronological tie-breaking by ID", () => {
    const all = chronologicalRuns(
      runs(
        raw(9),
        raw(2),
        raw(6, { date: "2026-11-29T23:00:00Z" }),
        raw(1, { date: "2026-11-30T01:00:00+08:00" })
      )
    );
    expect(all.map(run => run.id)).toEqual([2, 9, 1, 6]);
    expect(trendRows(all, ["distance", "pace"], false)).toHaveLength(4);
    expect(monthlyDistance(all)).toHaveLength(1);
    expect(monthlyDistance(all)[0].count).toBe(4);
  });
});

describe("shared cohort intersections and reset", () => {
  const history = runs(
    raw(1, { date: "2026-10-31", running_shoes: "Shoe B" }),
    raw(2, {
      distance_km: 8,
      average_pace: "5.5",
      temperature: -2,
      average_heart_rate: 140,
    }),
    raw(3, {
      distance_km: 10,
      average_pace: "5:30",
      route_type: "Trail",
      average_heart_rate: 150,
    }),
    raw(4, { distance_km: 8, average_pace: "6.5", running_type: "Tempo" }),
    raw(5, { distance_km: 8, average_pace: null, temperature: null })
  );
  it("intersects date/type/route/shoe/distance/metric/month/bin/brush filters", () => {
    const filters = {
      ...defaultRunFilters(),
      preset: "30" as const,
      type: "Easy",
      route: "Road",
      shoe: "Shoe A",
      distanceMin: "5",
      distanceMax: "9",
      metric: "pace" as const,
      metricMin: "300",
      metricMax: "359.99",
      month: "2026-11",
      distanceBin: "5to10",
      paceBin: "5to6",
      heartRateBin: "140to160",
      brushFrom: today,
      brushTo: today,
    };
    expect(filterRuns(history, filters, today).map(run => run.id)).toEqual([2]);
    expect(summarizeRuns(filterRuns(history, filters, today)).distance).toBe(8);
    expect(shoeComparison(filterRuns(history, filters, today))[0].count).toBe(
      1
    );
    expect(monthlyDistance(filterRuns(history, filters, today))[0].count).toBe(
      1
    );
    expect(
      distribution(filterRuns(history, filters, today), "pace").find(
        bin => bin.key === "5to6"
      )?.count
    ).toBe(1);
    expect(filterRuns(history, defaultRunFilters(), today)).toHaveLength(5);
  });
  it("uses inclusive numeric bounds and permits negative temperature", () => {
    expect(
      filterRuns(
        history,
        {
          ...defaultRunFilters(),
          metric: "temperature",
          metricMin: "-2",
          metricMax: "-2",
        },
        today
      ).map(run => run.id)
    ).toEqual([2]);
    expect(
      filterRuns(
        history,
        {
          ...defaultRunFilters(),
          metric: "pace",
          metricMin: "330",
          metricMax: "330",
        },
        today
      ).map(run => run.id)
    ).toEqual([1, 2, 3]);
    expect(
      filterRuns(
        history,
        { ...defaultRunFilters(), distanceMin: "9", distanceMax: "5" },
        today
      )
    ).toHaveLength(0);
    expect(
      filterRuns(history, { ...defaultRunFilters(), metricMin: "bad" }, today)
    ).toHaveLength(0);
  });
  it("retains full supplied history, never only a 30-row page, 200 rows, or last 12/20 runs", () => {
    const full = runs(
      ...Array.from({ length: 501 }, (_, index) =>
        raw(index + 1, {
          date: index < 250 ? "2020-01-01" : today,
          distance_km: 1,
        })
      )
    );
    const selected = filterRuns(full, defaultRunFilters(), today);
    expect(selected).toHaveLength(501);
    expect(summarizeRuns(selected).distance).toBe(501);
    expect(trendRows(selected, ["distance"], false)).toHaveLength(501);
    expect(monthlyDistance(selected).map(month => month.count)).toEqual([
      250, 251,
    ]);
    expect(selected[0].raw).toBe(full[0].raw);
  });
  it("Brush expands index bounds to full inclusive HK dates and filters every summary", () => {
    const source = runs(
      raw(1, { date: "2026-11-28" }),
      raw(2, { date: "2026-11-29" }),
      raw(3, { date: "2026-11-29T12:00:00+08:00" }),
      raw(4),
      raw(5, { date: "2026-11-30T18:00:00+08:00" })
    );
    const bounds = brushDateBounds(source, 2, 3)!;
    expect(bounds).toEqual({ brushFrom: "2026-11-29", brushTo: today });
    const filtered = filterRuns(
      source,
      { ...defaultRunFilters(), ...bounds },
      today
    );
    expect(filtered.map(run => run.id)).toEqual([2, 3, 4, 5]);
    expect(summarizeRuns(filtered).count).toBe(4);
    expect(monthlyDistance(filtered)[0].count).toBe(4);
    expect(shoeComparison(filtered)[0].count).toBe(4);
    expect(
      filterRuns(source, { ...defaultRunFilters(), ...bounds }, today, true)
    ).toHaveLength(5);
    expect(brushDateBounds(source, -1, 3)).toBeNull();
    expect(brushDateBounds(source, 3, 2)).toBeNull();
    expect(brushDateBounds(source, 0, 99)).toBeNull();
  });
});

describe("bins, scaling and statistical denominators", () => {
  it("assigns each boundary to exactly one lower-inclusive, upper-exclusive bin", () => {
    for (const [bins, values] of [
      [DISTANCE_BINS, [5, 10, 21.1, 42.195]],
      [PACE_BINS, [240, 300, 360, 420, 480]],
      [HEART_RATE_BINS, [100, 120, 140, 160, 180]],
    ] as const) {
      for (const value of values) {
        const matches = bins.filter(bin => inBin(value, bin));
        expect(matches).toHaveLength(1);
        expect(matches[0].lower).toBe(value);
      }
      expect(bins.some(bin => inBin(null, bin))).toBe(false);
    }
    const selected = filterRuns(
      runs(
        raw(1, { distance_km: 4.99 }),
        raw(2, { distance_km: 5 }),
        raw(3, { distance_km: 10 })
      ),
      { ...defaultRunFilters(), distanceBin: "5to10" },
      today
    );
    expect(selected.map(run => run.id)).toEqual([2]);
  });
  it("normalizes each metric independently, placing constants at 50 and keeping null gaps", () => {
    const cohort = runs(
      raw(1, { distance_km: 5, average_pace: "5", temperature: -5 }),
      raw(2, { distance_km: 5, average_pace: "7", temperature: 5 }),
      raw(3, { distance_km: null, average_pace: null, temperature: null })
    );
    const ranges = metricRanges(cohort, ["distance", "pace", "temperature"]);
    expect(normalizeMetric(5, ranges.distance)).toBe(50);
    expect(normalizeMetric(null, ranges.distance)).toBeNull();
    const rows = trendRows(cohort, ["distance", "pace", "temperature"], true);
    expect(rows[0]).toMatchObject({ distance: 50, pace: 0, temperature: 0 });
    expect(rows[1]).toMatchObject({
      distance: 50,
      pace: 100,
      temperature: 100,
    });
    expect(rows[2]).toMatchObject({
      distance: null,
      pace: null,
      temperature: null,
    });
    expect(rows[0].metrics.pace).toBe(300);
  });
  it("uses arithmetic mean of recorded paces and run-average HR with honest sample counts", () => {
    const summary = summarizeRuns(
      runs(
        raw(1, { distance_km: 1, average_pace: "5", average_heart_rate: 120 }),
        raw(2, { distance_km: 10, average_pace: "7", average_heart_rate: 160 }),
        raw(3, {
          distance_km: null,
          average_pace: null,
          average_heart_rate: null,
          hour: null,
          minutes: null,
          second: null,
        })
      )
    );
    expect(summary).toMatchObject({
      count: 3,
      distance: 11,
      distanceSamples: 2,
      pace: 360,
      paceSamples: 2,
      heartRate: 140,
      hrSamples: 2,
      durationSamples: 2,
    });
    expect(
      summarizeRuns(
        runs(
          raw(4, {
            distance_km: null,
            hour: null,
            minutes: null,
            second: null,
            average_pace: null,
            average_heart_rate: null,
          })
        )
      )
    ).toMatchObject({
      count: 1,
      distance: null,
      durationMinutes: null,
      pace: null,
      heartRate: null,
    });
    expect(summarizeRuns([])).toMatchObject({
      count: 0,
      distance: null,
      durationMinutes: null,
      pace: null,
      heartRate: null,
    });
  });
});
