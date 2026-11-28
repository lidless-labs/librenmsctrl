export type HealthMetric = "errors_in" | "errors_out" | "utilization";

export const PORT_HEALTH_COLUMNS =
  "device_id,ifName,ifInErrors_rate,ifOutErrors_rate,ifSpeed,ifInOctets_rate,ifOutOctets_rate";

type Port = Record<string, unknown>;

function nonnegativeNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function utilizationPercent(port: Port): number | null {
  const speed = nonnegativeNumber(port.ifSpeed);
  const inbound = nonnegativeNumber(port.ifInOctets_rate);
  const outbound = nonnegativeNumber(port.ifOutOctets_rate);
  if (speed === null || speed === 0 || inbound === null || outbound === null) return null;
  // Combined directions: octets/sec * 8 / bits/sec * 100. Full duplex can exceed 100%.
  const percent = ((inbound + outbound) * 8 / speed) * 100;
  return Number.isFinite(percent) ? percent : null;
}

export function rankPortHealth(ports: Port[], metric: HealthMetric, limit: number) {
  return ports
    .map((port) => {
      const utilization_percent = utilizationPercent(port);
      const score = metric === "utilization"
        ? utilization_percent
        : nonnegativeNumber(port[metric === "errors_in" ? "ifInErrors_rate" : "ifOutErrors_rate"]);
      return { port: { ...port, utilization_percent }, score };
    })
    .sort((a, b) => {
      if (a.score === null) return b.score === null ? 0 : 1;
      if (b.score === null) return -1;
      return b.score - a.score;
    })
    .slice(0, limit)
    .map(({ port }) => port);
}
