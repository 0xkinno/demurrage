import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@demurrage/client", "@demurrage/core", "@demurrage/jupiter"],
  serverExternalPackages: [],
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  webpack: (cfg, { isServer }) => {
    if (!isServer) {
      cfg.resolve.fallback = { ...(cfg.resolve.fallback || {}), fs: false, path: false, os: false, crypto: false };
    }
    return cfg;
  },
  typescript: { ignoreBuildErrors: false },
};
export default config;
