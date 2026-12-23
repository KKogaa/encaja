import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // In development Next.js prints their arguments: text that renters paste.
  logging: { serverFunctions: false },
};

export default nextConfig;
