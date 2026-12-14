import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site/clinic";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/login", "/leads", "/metrics", "/inbox", "/api/", "/embed"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
