import type { NextConfig } from "next";

// The deployed API. The API_PROXY_TARGET variable overrides it.
const API_PROXY_TARGET = process.env.API_PROXY_TARGET || "https://legaldiary-imsc.onrender.com";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // When deployed, the API is reached through this site, so the sign-in cookie stays first-party.
  // Local development calls the API directly and never uses this path.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_PROXY_TARGET}/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
