export const geminiConfig = {
  url: "https://generativelanguage.googleapis.com/v1beta/models",
  firstRetryDelayMs: 500,
  // Gemini 2.5 takes a number of thinking tokens, which count against maxTokens, not a level.
  thinkingBudgets: { low: 1024, medium: 2048, high: 3072 },
};
