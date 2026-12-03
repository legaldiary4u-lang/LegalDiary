import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // When deployed, the API is reached through this site, so the sign-in cookie stays first-party.
  // Local development calls the API directly and leaves API_PROXY_TARGET unset.
  async rewrites() {
    const api = process.env.API_PROXY_TARGET;
    return api ? [{ source: "/api/:path*", destination: `${api}/:path*` }] : [];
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
