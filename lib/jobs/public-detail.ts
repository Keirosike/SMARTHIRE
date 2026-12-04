import { cache } from "react";
import { z } from "zod";
import { createPublicJobsClient } from "./search";

export const getPublicJob = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) return null;
  return createPublicJobsClient().from("jobs")
    .select("title, location, description, company_id, company_name, required_skills, published_at, employment_type, work_arrangement, salary_label, show_company_logo, responsibilities, required_qualifications, preferred_qualifications, education_requirements, experience_requirements, application_deadline")
    .eq("id", id).is("closed_at", null).not("published_at", "is", null).maybeSingle();
});
