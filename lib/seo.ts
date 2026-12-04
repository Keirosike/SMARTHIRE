import type { Metadata } from "next";
import { authUrl } from "@/lib/auth/config";

export function publicMetadata(title: string, description: string, path: string): Metadata {
  const canonical = authUrl(path);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, siteName: "SmartHire Agent", type: "website" },
  };
}

export function jobPostingData(job: {
  title: string; description: string; company_name: string; published_at: string | null;
  location: string; work_arrangement: string | null; application_deadline: string | null;
  responsibilities: string | null; required_qualifications: string | null; preferred_qualifications: string | null;
  education_requirements: string | null; experience_requirements: string | null; required_skills: string[];
}, path: string) {
  const locality = /^([^,]+),\s*Philippines$/i.exec(job.location.trim())?.[1]?.trim();
  const deadline = job.application_deadline ? job.application_deadline + "T23:59:59+08:00" : undefined;
  if (!locality || !job.published_at || !job.description.trim() || job.description.trim() === job.title.trim() ||
    !["On-site", "Hybrid"].includes(job.work_arrangement ?? "") ||
    (deadline && (!(Date.parse(deadline) > Date.now())))) return null;
  const description = [job.description, job.responsibilities, job.required_qualifications, job.preferred_qualifications,
    job.education_requirements, job.experience_requirements, job.required_skills.join(", ")]
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => "<p>" + part.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</p>").join("");
  return {
    "@context": "https://schema.org", "@type": "JobPosting",
    url: authUrl(path).href, title: job.title, description, datePosted: job.published_at,
    validThrough: deadline,
    hiringOrganization: { "@type": "Organization", name: job.company_name },
    jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: locality, addressCountry: "PH" } },
  };
}
