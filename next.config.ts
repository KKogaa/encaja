import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingExcludes: { "/*": ["./data/**/*"] },
  poweredByHeader: false,
  // In development Next.js prints their arguments: text that renters paste.
  logging: { serverFunctions: false },
};

export default nextConfig;
