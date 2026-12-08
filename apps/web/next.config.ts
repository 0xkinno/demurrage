import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@demurrage/client", "@demurrage/core", "@demurrage/jupiter"],
  serverExternalPackages: [],
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [{ source: "/actions.json", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Access-Control-Allow-Methods", value: "GET,OPTIONS" }] }];
  },
  webpack: (cfg, { isServer }) => {
    if (!isServer) {
      cfg.resolve.fallback = { ...(cfg.resolve.fallback || {}), fs: false, path: false, os: false, crypto: false };
    }
    return cfg;
  },
  typescript: { ignoreBuildErrors: false },
};
export default config;
