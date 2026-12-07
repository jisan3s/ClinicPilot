import type { NextConfig } from "next";

// A single explicit origin is used for both framing permission and resize messages.
const clinicSiteOrigin = new URL(
  process.env.CLINIC_SITE_ORIGIN || "http://localhost:3001",
).origin;
if (!/^https?:\/\//.test(clinicSiteOrigin))
  throw new Error("CLINIC_SITE_ORIGIN must be an HTTP(S) origin");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      // Next applies the last matching header with the same key. No X-Frame-Options
      // is set here: SAMEORIGIN would block this intentional cross-origin embed.
      {
        source: "/embed",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `frame-ancestors 'self' ${clinicSiteOrigin}`,
          },
        ],
      },
    ];
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
