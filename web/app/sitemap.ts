import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site/clinic";
export default function sitemap(): MetadataRoute.Sitemap {
  return [""].map((path) => ({
    url: `${siteUrl}${path}`,
    changeFrequency: "monthly",
    priority: path ? 0.7 : 1,
  }));
}
