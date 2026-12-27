export function isGemini(model: string): boolean {
  return model.startsWith("gemini-");
}

/** Newer Claude models refuse a request that forces a tool call. */
export function canForceTool(model: string): boolean {
  return model.startsWith("claude-haiku-");
}

export function apiKeyVariable(model: string): string {
  return isGemini(model) ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY";
}
