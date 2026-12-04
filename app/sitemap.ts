import type { MetadataRoute } from "next";
import { authUrl } from "@/lib/auth/config";
import { createPublicJobsClient } from "@/lib/jobs/search";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { data } = await createPublicJobsClient().from("jobs").select("id,published_at")
    .is("closed_at", null).not("published_at", "is", null)
    .order("published_at", { ascending: false }).order("id").limit(1000);
  return ["/", "/jobs"].map((path) => ({ url: authUrl(path).href })).concat(
    (data ?? []).map(({ id }) => ({ url: authUrl("/jobs/" + id).href })),
  );
}
