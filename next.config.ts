import type { NextConfig } from "next";

// Cache Components is off: the investigate route needs `runtime = 'nodejs'`, which it does not allow.
const nextConfig: NextConfig = {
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
