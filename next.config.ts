import type { NextConfig } from "next";
import { applyWorktreeDatabase } from "./scripts/dev-database.mjs";

applyWorktreeDatabase();

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // In development Next.js prints their arguments: text that renters paste.
  logging: { serverFunctions: false },
};

export default nextConfig;
