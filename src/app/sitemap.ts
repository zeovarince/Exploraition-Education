import type { MetadataRoute } from "next";
import { getSiteUrl, PAGE_METADATA } from "@/lib/seo/metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const lastModified = new Date();

  return (Object.entries(PAGE_METADATA) as Array<
    [string, (typeof PAGE_METADATA)[keyof typeof PAGE_METADATA]]
  >)
    .filter(([, meta]) => meta.indexable)
    .map(([route, meta]) => ({
      url: route === "/" ? siteUrl : `${siteUrl}${route}`,
      lastModified,
      changeFrequency: "changeFrequency" in meta ? meta.changeFrequency : "monthly",
      priority: "priority" in meta ? meta.priority : 0.5,
    }));
}
