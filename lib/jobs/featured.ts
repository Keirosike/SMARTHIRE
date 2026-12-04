import "server-only";
import { unstable_cache } from "next/cache";
import { getOpenJobs } from "./search";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const featuredJobsTag = "public-featured-jobs";

const cachedFeaturedJobs = unstable_cache(async (projectUrl: string) => {
  const result = await getOpenJobs({}, 3, projectUrl);
  if (result.error) throw new Error("Featured jobs unavailable");
  return result.data;
}, [featuredJobsTag], { tags: [featuredJobsTag], revalidate: 60 });

export async function getFeaturedJobs() {
  try {
    return { data: await cachedFeaturedJobs(getSupabaseConfig().url), error: false };
  } catch {
    return { data: [], error: true };
  }
}
