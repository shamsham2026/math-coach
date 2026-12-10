import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev server is opened at 127.0.0.1. Without this, Next blocks
  // hydration assets and the page stays a static shell.
  allowedDevOrigins: ["127.0.0.1"],
  // cacheComponents + partialPrefetching hang on the Workers runtime
  // (tail shows the request hung and the runtime cancelled it, with a
  // Next.js warning about Cache Components + setTimeout), so keep them off.
  // cacheComponents: true,
  // partialPrefetching: true,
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

import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
