import type { Metadata } from "next";
import { siteUrl } from "./clinic";
export function pageMetadata(
  title: string,
  description: string,
  path: string,
): Metadata {
  return {
    title: `${title} | Mintleaf Dental`,
    description,
    alternates: { canonical: `${siteUrl}${path}` },
    openGraph: {
      title: `${title} | Mintleaf Dental`,
      description,
      url: `${siteUrl}${path}`,
      siteName: "Mintleaf Dental",
      type: "website",
      locale: "en_US",
    },
  };
}
