export function joinedHomes(codes: Record<string, string> = {}) {
  return async (asked: string[]) => ({
    status: "read" as const,
    current: new Map(
      Object.entries(codes).filter(([code]) => asked.includes(code)),
    ),
  });
}
