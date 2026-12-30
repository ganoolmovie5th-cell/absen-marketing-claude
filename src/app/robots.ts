import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
// Aplikasi internal: hanya /login yang boleh dirayapi, sisanya tertutup.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/login", disallow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
