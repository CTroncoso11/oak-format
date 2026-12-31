/** How long something of a plan takes: `5d`, `1.5w`. */
export const PLAN_SPAN = /^\d+(\.\d+)?[dw]$/;
/** The same up to `PLAN_SPAN_MAX`. */
export const SHORT_PLAN_SPAN = /^\d{1,4}(\.\d+)?[dw]$/;

/** A time of the movement: `2s`, `1.5s` or `800ms`. */
export const DURATION = /^(\d+(?:\.\d+)?)(ms|s)$/;

export function durationMs(text: string): number | undefined {
  const [, amount, unit] = DURATION.exec(text) ?? [];
  return amount === undefined ? undefined : Math.round(Number(amount) * (unit === 's' ? 1000 : 1));
}

export function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  return Number.isInteger(seconds) ? `${seconds}s` : `${ms}ms`;
}
