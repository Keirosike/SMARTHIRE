import type { MetadataRoute } from "next";
import { authUrl } from "@/lib/auth/config";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: authUrl("/sitemap.xml").href };
}
