import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { globalNotFound: true },
  // Product photos are pre-built WebP variants; the loader picks one instead of re-encoding.
  images: { loader: "custom", loaderFile: "./src/lib/imageLoader.ts" },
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
