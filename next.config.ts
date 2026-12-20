import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cold-outreach entry point: "/" lands straight on the prospect's branded live tracker.
  // Next.js forwards the incoming query string (?shop=...&suburb=...) on redirects.
  async redirects() {
    return [{ source: "/", destination: "/track/tok-hilux-842", permanent: false }];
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
