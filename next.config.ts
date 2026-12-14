import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every signed-in page is per-user and rendered on request, so Cache
  // Components' static prerendering doesn't buy much here yet.
  cacheComponents: false,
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
