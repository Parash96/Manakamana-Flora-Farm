import type { MetadataRoute } from "next";
import { siteUrl } from "@/seo/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/account", "/ne/account"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
