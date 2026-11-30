import { sql, type SQL } from "drizzle-orm";

export type RunningAnalyticsCursor = { afterId: number; maxId: number };
export type RunningAnalyticsPageInput = { cursor?: RunningAnalyticsCursor | null; pageSize: number };
type Reader = { execute: (query: SQL) => Promise<unknown> };
function rowsOf(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && "rows" in value && Array.isArray(value.rows)) return value.rows;
  return [];
}

/** Summary columns only. The existing personal legacy table has no user_id.
 * New records above the first page's maxId are not mixed into an in-flight read.
 * Original FIT/route/lap data is fetched by id only when opening a detail.
 */
export async function readRunningAnalyticsPage(db: Reader, input: RunningAnalyticsPageInput) {
  if (input.cursor && input.cursor.afterId > input.cursor.maxId) throw new Error("Invalid running history cursor");
  const countRows = rowsOf(await db.execute(input.cursor
    ? sql`SELECT COUNT(*)::int AS total FROM running_logs WHERE id <= ${input.cursor.maxId} LIMIT 1`
    : sql`SELECT COUNT(*)::int AS total, COALESCE(MAX(id), 0)::bigint AS max_id FROM running_logs LIMIT 1`));
  const total = Number(countRows[0]?.total ?? 0);
  const maxId = input.cursor?.maxId ?? Number(countRows[0]?.max_id ?? 0);
  const afterId = input.cursor?.afterId ?? 0;
  const rows = rowsOf(await db.execute(sql`
    SELECT id, date, running_type, route_type, running_shoes, shoes_id,
           distance_km, hour, minutes, second, average_pace, best_pace,
           average_heart_rate, maximum_heart_rate, average_cadence, max_cadence,
           avg_stride_length_m, avg_vertical_ratio, vertical_oscillation_cm,
           avg_ground_contact_time_ms, calories, temperature, humidity, wind_speed,
           apparent_temp, precipitation, weather_code, weather_condition,
           weather_location, weather_observed_at, weather_source, notes,
           CASE WHEN jsonb_typeof(time_series::jsonb) = 'array'
                THEN jsonb_array_length(time_series::jsonb) ELSE 0 END AS time_series_sample_count
    FROM running_logs WHERE id > ${afterId} AND id <= ${maxId}
    ORDER BY id ASC LIMIT ${input.pageSize}
  `));
  const lastId = Number(rows.at(-1)?.id ?? afterId);
  const nextCursor = rows.length === input.pageSize && lastId < maxId ? { afterId: lastId, maxId } : undefined;
  return { rows, total, nextCursor, snapshotMaxId: maxId };
}
