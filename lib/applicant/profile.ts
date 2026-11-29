import { z } from "zod";

const requiredText = (limit: number) => z.string().trim().min(1, "Required.").max(limit);
const optionalText = (limit: number) => z.string().trim().max(limit).transform((value) => value || null);
const dates = {
  start_date: z.iso.date("Enter a valid start date."),
  end_date: z.union([z.iso.date("Enter a valid end date."), z.literal("")]).transform((value) => value || null),
};
const validDates = ({ start_date, end_date }: { start_date: string; end_date: string | null }) =>
  !end_date || end_date >= start_date;
const dateError = { path: ["end_date"], message: "End date must be on or after the start date." };

export const personalSchema = z.object({
  display_name: requiredText(120),
  headline: requiredText(120),
  location: requiredText(120),
  phone: optionalText(40),
  summary: optionalText(2000),
});

export const entrySchemas = {
  education: z.object({
    institution: requiredText(160),
    credential: requiredText(160),
    field_of_study: optionalText(160),
    ...dates,
  }).refine(validDates, dateError),
  experience: z.object({
    employer: requiredText(160),
    job_title: requiredText(160),
    description: optionalText(2000),
    ...dates,
  }).refine(validDates, dateError),
  skills: z.object({ name: requiredText(80) }),
};

export type EntryKind = keyof typeof entrySchemas;
export type ProfileFormState = { error?: string; saved?: boolean };
export type EntryValues = Record<string, string | null | undefined>;
export type ProfileEntry = EntryValues & { id: string };

export function profileCompletion(sections: readonly boolean[]) {
  return sections.filter(Boolean).length * 20;
}
