import { z } from "zod";

export const steps = ["information", "contact", "representative", "verification"] as const;
export const stepTitles = ["Company information", "Location and contact details", "Employer representative", "Company verification"];
export const sizes = ["1–10", "11–50", "51–200", "201–500", "501–1000", "1001+"] as const;
export const types = ["Sole proprietorship", "Partnership", "Corporation"] as const;

const required = (max: number) => z.string().trim().min(1).max(max);
const email = z.string().trim().max(254).pipe(z.email());
const url = z.string().trim().max(500).refine((value) => !value || z.url({ protocol: /^https?$/ }).safeParse(value).success);
export const schemas = {
  information: z.object({
    name: required(200), industry: required(120), company_size: z.enum(sizes), company_type: z.enum(types),
    description: required(2000), year_established: z.string().refine((year) => !year ||
      (/^\d{4}$/.test(year) && Number(year) >= 1800 && Number(year) <= new Date().getFullYear())),
  }),
  contact: z.object({
    business_address: required(300), city: required(120), province: required(120), contact_email: email,
    contact_phone: required(40), website: url, social_url: url,
  }),
  representative: z.object({
    full_name: required(160), designation: required(120), business_email: email, contact_number: required(40),
  }),
};

export type Company = {
  id: string;
  owner_profile_id: string | null;
  name: string;
  industry: string | null;
  description: string | null;
  location: string | null;
  website: string | null;
  contact_email: string | null;
  contact_phone: string | null;
};

export type Verification = {
  id: string;
  company_name: string;
  company_type: string;
  identity_version: number;
  registration_type: string;
  registration_number: string;
  has_permit: boolean;
  status: "pending" | "verified" | "rejected";
  rejection_reason: string | null;
};

export const verificationColumns = "id, company_name, company_type, identity_version, registration_type, registration_number, has_permit, status, rejection_reason";
