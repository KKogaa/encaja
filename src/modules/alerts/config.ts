import "server-only";

export function alertsConfig() {
  return { enabled: process.env.MATCH_ALERTS === "on" };
}
