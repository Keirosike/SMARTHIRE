import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { employmentTypes, workArrangements } from "./metadata";

export type SearchParams = Record<string, string | string[] | undefined>;
export type Listing = {
  id: string; title: string; company_name: string; location: string; description: string;
  required_skills: string[]; published_at: string; employment_type: string | null;
  work_arrangement: string | null; salary_label: string | null; show_company_logo: boolean;
};

export const listingFields = "id, title, company_name, location, description, required_skills, published_at, employment_type, work_arrangement, salary_label, show_company_logo";
export const jobPageSize = 12;
export const textParam = (value: SearchParams[string]) => typeof value === "string" ? value.trim().slice(0, 100) : "";
export const pageParam = (value: SearchParams[string]) => typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;

// Quote the entire PostgREST expression value and escape SQL LIKE metacharacters.
export function patternParam(value: string) {
  const pattern = "%" + value.replace(/\*/g, "").replace(/[\\%_]/g, "\\$&") + "%";
  return '"' + pattern.replace(/[\\"]/g, "\\$&") + '"';
}

export const listingDate = (value: string) => new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeZone: "Asia/Manila",
}).format(new Date(value));

export function createPublicJobsClient() {
  const { url, publishableKey } = getSupabaseConfig();
  return createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function jobFilters(params: SearchParams) {
  return {
    q: textParam(params.q), location: textParam(params.location), skill: textParam(params.skill).toLowerCase(),
    type: employmentTypes.find((value) => value === params.type) ?? "",
    arrangement: workArrangements.find((value) => value === params.arrangement) ?? "",
    sort: params.sort === "oldest" ? "oldest" : "newest",
    page: pageParam(params.page),
  };
}

export async function getOpenJobs(params: SearchParams, size = jobPageSize) {
  const filters = jobFilters(params);
  const client = createPublicJobsClient();
  let query = client.from("jobs").select(listingFields).is("closed_at", null).not("published_at", "is", null);
  if (filters.q) query = query.or(["title", "description", "company_name"].map((field) => field + ".ilike." + patternParam(filters.q)).join(","));
  if (filters.location) query = query.or("location.ilike." + patternParam(filters.location));
  if (filters.skill) query = query.filter("required_skills", "cs", '{"' + filters.skill.replace(/[\\"]/g, "\\$&") + '"}');
  if (filters.type) query = query.eq("employment_type", filters.type);
  if (filters.arrangement) query = query.eq("work_arrangement", filters.arrangement);
  const offset = (filters.page - 1) * size;
  const result = await query.order("published_at", { ascending: filters.sort === "oldest" }).order("id")
    .range(offset, offset + size).returns<Listing[]>();
  return { data: result.data?.slice(0, size) ?? [], error: result.error, hasNext: (result.data?.length ?? 0) > size };
}
