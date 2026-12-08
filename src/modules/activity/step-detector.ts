export interface StepDetectorOptions {
  /** Weight given to each new sample when tracking the movement baseline. */
  baselineAlpha?: number;
  /** Movement above the baseline required to register a step. */
  stepThreshold?: number;
  /** Movement must fall below this to re-arm the detector. */
  rearmThreshold?: number;
  /** Minimum milliseconds between registered steps. */
  cooldownMs?: number;
  /** Starting baseline in m/s² (Earth gravity). */
  initialBaseline?: number;
}

export interface StepDetector {
  /** Forget the current baseline and cooldown. */
  reset(): void;
  /** Feed one accelerometer magnitude sample; returns true for a new step. */
  process(magnitude: number, now: number): boolean;
}

/**
 * Lightweight peak detector for phone accelerometer magnitudes. It keeps an
 * exponential moving baseline so slow orientation changes are ignored, then
 * counts a step when movement spikes above the baseline, re-arming only after
 * the signal settles and the cooldown has elapsed.
 */
export function createStepDetector(
  options: StepDetectorOptions = {}
): StepDetector {
  const {
    baselineAlpha = 0.08,
    stepThreshold = 1.25,
    rearmThreshold = 0.25,
    cooldownMs = 260,
    initialBaseline = 9.81,
  } = options;

  let baseline = initialBaseline;
  let armed = true;
  let lastStepAt = Number.NEGATIVE_INFINITY;

  function reset() {
    baseline = initialBaseline;
    armed = true;
    lastStepAt = Number.NEGATIVE_INFINITY;
  }

  function process(magnitude: number, now: number): boolean {
    if (!Number.isFinite(magnitude) || !Number.isFinite(now)) return false;

    baseline = baseline * (1 - baselineAlpha) + magnitude * baselineAlpha;
    const movement = magnitude - baseline;

    if (movement > stepThreshold && armed && now - lastStepAt > cooldownMs) {
      lastStepAt = now;
      armed = false;
      return true;
    }

    if (movement < rearmThreshold) armed = true;
    return false;
  }

  return { reset, process };
}
