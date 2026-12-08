/**
 * Timezone-aware date helpers used by NIVORA's deterministic scheduling engines.
 * All persisted instants remain ISO-8601 UTC; wall-clock times are interpreted
 * in the user's IANA timezone.
 */

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const TIME_VALUE = /^\d{2}:\d{2}(?::\d{2})?$/;

function formatter(timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function partValue(parts: Intl.DateTimeFormatPart[], type: string): number {
  const value = parts.find((part) => part.type === type)?.value;
  return Number(value ?? 0);
}

/** Offset of an IANA timezone at a given instant, in milliseconds. */
export function getTimeZoneOffsetMs(
  instant: string | number | Date,
  timeZone: string
): number {
  const instantMs =
    typeof instant === "number"
      ? instant
      : instant instanceof Date
        ? instant.getTime()
        : new Date(instant).getTime();
  if (Number.isNaN(instantMs)) throw new Error(`Invalid instant: ${String(instant)}`);

  const parts = formatter(timeZone).formatToParts(new Date(instantMs));
  const localAsUtc = Date.UTC(
    partValue(parts, "year"),
    partValue(parts, "month") - 1,
    partValue(parts, "day"),
    partValue(parts, "hour"),
    partValue(parts, "minute"),
    partValue(parts, "second")
  );

  // Round to whole minutes: Intl does not expose sub-second precision here.
  return Math.round((localAsUtc - instantMs) / 60000) * 60000;
}

/** Converts a wall-clock date + time in `timeZone` to a UTC ISO instant. */
export function zonedWallTimeToUtc(
  dateKey: string,
  time: string,
  timeZone = "UTC"
): string {
  if (!DATE_KEY.test(dateKey)) throw new Error(`Invalid date key: ${dateKey}`);
  if (!TIME_VALUE.test(time)) throw new Error(`Invalid time: ${time}`);

  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute, second = 0] = time.split(":").map(Number);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);

  // Iterating resolves both standard/daylight offsets and their transition edge.
  let utcMs = localAsUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const next = localAsUtc - getTimeZoneOffsetMs(utcMs, timeZone);
    if (next === utcMs) break;
    utcMs = next;
  }

  return new Date(utcMs).toISOString();
}

/** Calendar date (`YYYY-MM-DD`) of an instant as observed in `timeZone`. */
export function dateKeyFromInstant(instant: string | Date, timeZone = "UTC"): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid instant: ${String(instant)}`);

  const parts = formatter(timeZone).formatToParts(date);
  const year = partValue(parts, "year").toString().padStart(4, "0");
  const month = partValue(parts, "month").toString().padStart(2, "0");
  const day = partValue(parts, "day").toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Wall-clock `HH:mm` of an instant as observed in `timeZone`. */
export function timeFromInstant(instant: string | Date, timeZone = "UTC"): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid instant: ${String(instant)}`);

  const parts = formatter(timeZone).formatToParts(date);
  return `${partValue(parts, "hour").toString().padStart(2, "0")}:${partValue(parts, "minute").toString().padStart(2, "0")}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  if (!DATE_KEY.test(dateKey)) throw new Error(`Invalid date key: ${dateKey}`);
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day));
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

/** Inclusive list of calendar dates touched by an instant range. */
export function dateKeysBetween(
  rangeStart: string,
  rangeEnd: string,
  timeZone = "UTC"
): string[] {
  const startKey = dateKeyFromInstant(rangeStart, timeZone);
  const endKey = dateKeyFromInstant(rangeEnd, timeZone);
  const keys: string[] = [];
  let cursor = startKey;

  while (cursor <= endKey && keys.length < 4000) {
    keys.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
  }

  return keys;
}

/** UTC bounds of a calendar day in the user's timezone. */
export function dayBoundsUtc(
  dateKey: string,
  timeZone = "UTC"
): { start_at: string; end_at: string } {
  return {
    start_at: zonedWallTimeToUtc(dateKey, "00:00", timeZone),
    end_at: zonedWallTimeToUtc(addDaysToDateKey(dateKey, 1), "00:00", timeZone),
  };
}

export function weekdayFromDateKey(dateKey: string): number {
  if (!DATE_KEY.test(dateKey)) throw new Error(`Invalid date key: ${dateKey}`);
  return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}
