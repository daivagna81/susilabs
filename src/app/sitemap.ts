import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteConfig.canonicalDomain;
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${base}/print`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/resin`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${base}/laser`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/milling`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/idea`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/materials`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
  ];
}
