import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  env: {
    NEXT_PUBLIC_CHAIN_ID: process.env.CHAIN_ID ?? "31337",
    NEXT_PUBLIC_EXPLORER_URL: process.env.EXPLORER_URL ?? "",
  },
};

export default nextConfig;
