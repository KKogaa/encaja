export function isGemini(model: string): boolean {
  return model.startsWith("gemini-");
}

export function apiKeyVariable(model: string): string {
  return isGemini(model) ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY";
}
