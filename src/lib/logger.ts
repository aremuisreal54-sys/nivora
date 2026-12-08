export type LogLevel = "debug" | "info" | "warn" | "error";

/** Minimal structured JSON logger used by domain services and API workers. */
export function log(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {}
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    service: "nivora",
    ...fields,
  };

  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
