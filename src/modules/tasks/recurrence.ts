import { RRule } from "rrule";
import {
  addDaysToDateKey,
  dateKeyFromInstant,
  timeFromInstant,
  zonedWallTimeToUtc,
} from "@/lib/date";

export interface ExpandRecurrenceInput {
  rule: string;
  /** Anchor instant of the first occurrence (RFC 5545 DTSTART equivalent). */
  dtstart: string;
  rangeStart: string;
  rangeEnd: string;
  timeZone?: string;
  maxOccurrences?: number;
}

/**
 * Expands an RFC 5545 RRULE into UTC instants.
 *
 * The RRULE is evaluated over calendar date keys rather than raw UTC instants,
 * so a "09:00 weekly" event stays at 09:00 wall-clock time across DST changes.
 */
export function expandRecurrence(input: ExpandRecurrenceInput): string[] {
  const { rule, dtstart, rangeStart, rangeEnd } = input;
  if (!rule.trim()) return [];

  const timeZone = input.timeZone ?? "UTC";
  const maxOccurrences = input.maxOccurrences ?? 500;
  const anchorKey = dateKeyFromInstant(dtstart, timeZone);
  const localTime = timeFromInstant(dtstart, timeZone);
  const untilKey = addDaysToDateKey(dateKeyFromInstant(rangeEnd, timeZone), 1);

  let parsed: Partial<ConstructorParameters<typeof RRule>[0]>;
  try {
    parsed = RRule.parseString(rule);
  } catch {
    return [];
  }
  if (!parsed.freq && parsed.freq !== 0) return [];

  const rrule = new RRule({
    ...parsed,
    dtstart: new Date(`${anchorKey}T00:00:00.000Z`),
    until: new Date(`${untilKey}T00:00:00.000Z`),
  });

  const occurrences = rrule.between(
    new Date(`${dateKeyFromInstant(rangeStart, timeZone)}T00:00:00.000Z`),
    new Date(`${untilKey}T00:00:00.000Z`),
    true
  );

  const rangeStartMs = new Date(rangeStart).getTime();
  const rangeEndMs = new Date(rangeEnd).getTime();

  return occurrences
    .map((occurrence) => zonedWallTimeToUtc(occurrence.toISOString().slice(0, 10), localTime, timeZone))
    .filter((iso) => {
      const ms = new Date(iso).getTime();
      return ms >= rangeStartMs && ms <= rangeEndMs;
    })
    .slice(0, maxOccurrences);
}

/** First occurrence strictly after `afterIso`, or null when the rule is exhausted. */
export function nextOccurrenceAfter(
  rule: string,
  dtstart: string,
  afterIso: string,
  timeZone = "UTC"
): string | null {
  const twoYearsLater = new Date(afterIso);
  twoYearsLater.setUTCFullYear(twoYearsLater.getUTCFullYear() + 2);

  return (
    expandRecurrence({
      rule,
      dtstart,
      rangeStart: afterIso,
      rangeEnd: twoYearsLater.toISOString(),
      timeZone,
      maxOccurrences: 1000,
    }).find((iso) => new Date(iso).getTime() > new Date(afterIso).getTime()) ?? null
  );
}
