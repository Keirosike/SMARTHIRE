import "server-only";
import { cache } from "react";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getEmployerCompany } from "./server";

export const applicationStatuses = [["submitted", "Submitted"], ["shortlisted", "Shortlisted"], ["declined", "Declined"]] as const;
export const recruitmentListingFields = "id,title,location,description,company_name,required_skills,published_at,closed_at,employment_type,work_arrangement,salary_label,show_company_logo,responsibilities,required_qualifications,preferred_qualifications,education_requirements,experience_requirements,application_deadline";
export const listingFilters = [["published", "Published"], ["draft", "Draft"], ["closed", "Closed"], ["expired", "Expired"]] as const;
export const todayInManila = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export type RecruitmentListing = {
  id: string; title: string; location: string; description: string; company_name: string; required_skills: string[];
  published_at: string | null; closed_at: string | null; employment_type: string | null; work_arrangement: string | null;
  salary_label: string | null; show_company_logo: boolean; responsibilities: string | null; required_qualifications: string | null;
  preferred_qualifications: string | null; education_requirements: string | null; experience_requirements: string | null;
  application_deadline: string | null;
};

export function listingState(job: Pick<RecruitmentListing, "closed_at" | "published_at" | "application_deadline">) {
  if (job.closed_at) return "closed";
  if (!job.published_at) return "draft";
  return job.application_deadline && job.application_deadline < todayInManila() ? "expired" : "published";
}

export const employerWorkspace = cache(async () => {
  const { user } = await requireRole("employer");
  const client = await createClient();
  const { company, error } = await getEmployerCompany(client, user.id);
  const owner = !!company && company.owner_profile_id === user.id;
  const readiness = owner ? await client.rpc("company_can_publish", { target: company.id }) : null;
  return { client, user, company, owner, ready: readiness?.data === true, error: error ?? readiness?.error };
});
