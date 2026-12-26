export function isClerkConfigured(): boolean {
  const publishableKey = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const secretKey = Boolean(process.env.CLERK_SECRET_KEY);
  if (publishableKey !== secretKey) {
    throw new Error(
      "Set both NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY, or neither",
    );
  }
  return publishableKey;
}

export const assistantTokenConfig = {
  maxChars: 4096,
};
