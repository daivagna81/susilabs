import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/print", "/resin", "/laser", "/milling", "/idea", "/materials", "/contact"],
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: `${siteConfig.canonicalDomain}/sitemap.xml`,
  };
}
