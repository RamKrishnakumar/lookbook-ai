import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@lookbook-ai/types",
    "@lookbook-ai/db",
    "@lookbook-ai/generator",
    "@lookbook-ai/templates",
    "@lookbook-ai/crawler",
  ],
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
