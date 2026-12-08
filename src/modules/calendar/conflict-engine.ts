export interface TimeInterval {
  id: string;
  source_id?: string;
  title: string;
  start_at: string;
  end_at: string;
  is_busy?: boolean;
}

export interface ConflictDetail {
  existingId: string;
  existingTitle: string;
  overlapMinutes: number;
  start_at: string;
  end_at: string;
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  conflicts: ConflictDetail[];
}

/**
 * Deterministic interval-overlap detector for NIVORA's Unified Calendar & NOVA proposals.
 * Adjacent intervals (e.g. 10:00-11:00 and 11:00-12:00) do NOT conflict.
 */
export function detectConflicts(
  candidate: { start_at: string; end_at: string; excludeId?: string },
  existingIntervals: TimeInterval[]
): ConflictCheckResult {
  const candStart = new Date(candidate.start_at).getTime();
  const candEnd = new Date(candidate.end_at).getTime();

  if (Number.isNaN(candStart) || Number.isNaN(candEnd) || candEnd <= candStart) {
    throw new Error("Invalid candidate interval: end_at must be strictly after start_at.");
  }

  const conflicts: ConflictDetail[] = [];

  for (const item of existingIntervals) {
    if (
      candidate.excludeId &&
      (item.id === candidate.excludeId || item.source_id === candidate.excludeId)
    ) {
      continue;
    }
    if (item.is_busy === false) continue;

    const itemStart = new Date(item.start_at).getTime();
    const itemEnd = new Date(item.end_at).getTime();

    const overlapStart = Math.max(candStart, itemStart);
    const overlapEnd = Math.min(candEnd, itemEnd);

    if (overlapEnd > overlapStart) {
      conflicts.push({
        existingId: item.id,
        existingTitle: item.title,
        overlapMinutes: Math.round((overlapEnd - overlapStart) / 60000),
        start_at: item.start_at,
        end_at: item.end_at,
      });
    }
  }

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
}

/**
 * Finds available time gaps within a day's working window given existing busy blocks.
 */
export function findAvailableSlots(
  windowStartIso: string,
  windowEndIso: string,
  busyIntervals: TimeInterval[],
  minDurationMinutes = 30,
  bufferMinutes = 10
): { start_at: string; end_at: string; durationMinutes: number }[] {
  const winStart = new Date(windowStartIso).getTime();
  const winEnd = new Date(windowEndIso).getTime();
  const bufferMs = bufferMinutes * 60000;

  const sortedBusy = busyIntervals
    .filter((b) => b.is_busy !== false)
    .map((b) => ({
      start: Math.max(winStart, new Date(b.start_at).getTime() - bufferMs),
      end: Math.min(winEnd, new Date(b.end_at).getTime() + bufferMs),
    }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const slots: { start_at: string; end_at: string; durationMinutes: number }[] = [];
  let cursor = winStart;

  for (const block of sortedBusy) {
    if (block.start > cursor) {
      const durationMinutes = Math.floor((block.start - cursor) / 60000);
      if (durationMinutes >= minDurationMinutes) {
        slots.push({
          start_at: new Date(cursor).toISOString(),
          end_at: new Date(block.start).toISOString(),
          durationMinutes,
        });
      }
    }
    cursor = Math.max(cursor, block.end);
  }

  if (winEnd > cursor) {
    const durationMinutes = Math.floor((winEnd - cursor) / 60000);
    if (durationMinutes >= minDurationMinutes) {
      slots.push({
        start_at: new Date(cursor).toISOString(),
        end_at: new Date(winEnd).toISOString(),
        durationMinutes,
      });
    }
  }

  return slots;
}
