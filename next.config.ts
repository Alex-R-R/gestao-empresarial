import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Extratos OFX de alguns meses passam de 1 MB.
    serverActions: { bodySizeLimit: "5mb" },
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
