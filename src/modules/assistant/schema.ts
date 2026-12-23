export type NewToken = { token: string; expiresAt: Date };

export type Connection =
  { status: "none" } | { status: "active" | "expired"; expiresAt: Date };
