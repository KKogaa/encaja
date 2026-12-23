import "server-only";

export function assistantConfig() {
  return {
    enabled: process.env.ASSISTANT_ACCESS === "on",
    tokenDays: 90,
  };
}
