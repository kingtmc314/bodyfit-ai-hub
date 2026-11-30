import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { readRunningAnalyticsPage } from "./runningAnalyticsRepository";
import { parseSavedRunningPace, formatRunningPace, runningShoeStatus, runningPBImprovement, filterRunningSelection } from "../client/src/lib/runningStudio";
import { readFileSync } from "node:fs";

const dialect = new PgDialect();
const queryText = (query: Parameters<PgDialect["sqlToQuery"]>[0]) => dialect.sqlToQuery(query);
const source = readFileSync(new URL("../client/src/pages/Running.tsx", import.meta.url), "utf8");

describe("running studio numeric and existing-record contracts", () => {
  it("supports stored decimal minute and clock pace without rounding to 4:60", () => {
    expect(parseSavedRunningPace("4:59.9")).toBeCloseTo(299.9);
    expect(parseSavedRunningPace("6.5")).toBe(390);
    expect(formatRunningPace(299.9)).toBe("5:00/km");
    for (const value of [null, "", "0", "4:60", "bad", "-1"]) expect(parseSavedRunningPace(value)).toBeNull();
  });
  it("derives status from actual dates rather than stale stored status", () => {
    expect(runningShoeStatus({ status: "Active", retirement_date: "2026-01-01", firstusedate: "2025-01-01" })).toBe("Retired");
    expect(runningShoeStatus({ status: "Retired", firstusedate: "2026-01-01" })).toBe("Active");
    expect(runningShoeStatus({ purchase_date: "2026-01-01" })).toBe("Not Yet Opened");
  });
  it("shows saved seconds against the earlier best, not the previous slower race", () => {
    const pb = { id: 4, date: "2026-11-30", distance_km: "5", finish_min: 20, finish_sec: 0 };
    const races = [
      { id: 1, date: "2025-01-01", distance_km: 5, finish_min: 22 },
      { id: 2, date: "2026-01-01", distance_km: 5, finish_min: 21 },
      { id: 3, date: "2026-11-30", distance_km: 5, finish_min: 19 },
      { id: 5, date: "2027-01-01", distance_km: 5, finish_min: 18 },
      { id: 6, date: "2026-01-01", distance_km: 10, finish_min: 40 },
    ];
    expect(runningPBImprovement(pb, races)).toBe(60);
    expect(runningPBImprovement({ ...pb, finish_min: 23 }, races)).toBeNull();
    expect(runningPBImprovement(pb, [])).toBeNull();
  });
  it("selected records use full cohort intersection and null-last numerical sorting", () => {
    const rows = [
      { id: 1, date: "2026-11-29T16:30:00Z", running_type: "Easy", running_shoes: "Alpha", average_pace: "5:00" },
      { id: 2, date: "2026-11-30", running_type: "Tempo", running_shoes: "Alpha", average_pace: "4.5" },
      { id: 3, date: "2026-11-28", running_type: "Easy", notes: "alpha", average_pace: null },
    ];
    expect(filterRunningSelection(rows, "Easy", "Alpha", "pace_asc").map(row => row.id)).toEqual([1, 3]);
    expect(filterRunningSelection(rows, "all", "", "date_asc").map(row => row.id)).toEqual([3, 2, 1]);
  });
  it("keeps full-details-before-edit and import target separated", () => {
    expect(source).toContain("utils.running.getGarminRunDetail.fetch");
    expect(source).toContain("openEdit(full)");
    expect(source).toContain("runningLogId={garminImportTargetId}");
    expect(source).not.toContain("runningLogId={editEntry ?");
    expect(source).toContain('runningShoeStatus(shoe) !== "Retired"');
    expect(source).toContain("setAnalysisSelection(null)");
    for (const field of ["maxCadence", "avgStrideLengthM", "avgVerticalRatio", "verticalOscillationCm"]) expect(source).toContain(field);
  });
  it("resolves every direct running-page translation key in both languages", () => {
    const keys = [...source.matchAll(/\bt\(['"]([^'"]+)['"]\)/g)].map(match => match[1]);
    for (const language of ["zh", "en"]) {
      const dictionary = JSON.parse(readFileSync(new URL(`../client/src/i18n/${language}.json`, import.meta.url), "utf8"));
      for (const key of keys) {
        const value = key.split(".").reduce((current, part) => current?.[part], dictionary);
        expect(value, `${language}:${key}`).toBeTypeOf("string");
        expect(value).not.toBe(key);
      }
    }
  });
});

describe("complete lean running history cursor", () => {
  it("uses bounded explicit summary columns, excludes raw samples and preserves first snapshot upper id", async () => {
    const execute = vi.fn().mockResolvedValueOnce({ rows: [{ total: 3, max_id: "90" }] }).mockResolvedValueOnce({ rows: [{ id: 3 }, { id: 7 }] });
    const page = await readRunningAnalyticsPage({ execute }, { pageSize: 2 });
    expect(page.nextCursor).toEqual({ afterId: 7, maxId: 90 });
    expect(page.total).toBe(3);
    const text = queryText(execute.mock.calls[1][0]);
    expect(text.sql).not.toContain("SELECT *");
    expect(text.sql).not.toContain("user_id");
    expect(text.sql).toContain("ORDER BY id ASC LIMIT");
    expect(text.sql).toContain("time_series_sample_count");
    expect(text.params).toEqual([0, 90, 2]);
  });
  it("completes additional pages beyond the old 200 limit without duplicating earlier ids", async () => {
    const execute = vi.fn().mockResolvedValueOnce([{ total: 439 }]).mockResolvedValueOnce([{ id: 439 }]);
    const page = await readRunningAnalyticsPage({ execute }, { pageSize: 200, cursor: { afterId: 438, maxId: 439 } });
    expect(page.nextCursor).toBeUndefined();
    expect(page.rows).toEqual([{ id: 439 }]);
    expect(queryText(execute.mock.calls[0][0]).params).toEqual([439]);
    expect(queryText(execute.mock.calls[1][0]).params).toEqual([438, 439, 200]);
  });
  it("returns an honest empty history and rejects nonprogressing cursor", async () => {
    const execute = vi.fn().mockResolvedValueOnce({ rows: [{ total: 0, max_id: 0 }] }).mockResolvedValueOnce({ rows: [] });
    expect(await readRunningAnalyticsPage({ execute }, { pageSize: 200 })).toMatchObject({ total: 0, rows: [], nextCursor: undefined });
    await expect(readRunningAnalyticsPage({ execute }, { pageSize: 200, cursor: { afterId: 2, maxId: 1 } })).rejects.toThrow("Invalid");
  });
});
