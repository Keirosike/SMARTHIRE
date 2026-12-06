import { z } from "zod";

export const applicationStatuses = [
  ["submitted", "Submitted"], ["shortlisted", "Shortlisted"],
  ["interview_invited", "Interview invited"], ["interview_confirmed", "Interview confirmed"],
  ["interview_reschedule", "Reschedule requested"], ["interview_declined", "Interview invitation declined"],
  ["interview_completed", "Interview completed"], ["offer_sent", "Offer received"],
  ["offer_accepted", "Offer accepted"], ["offer_declined", "Offer declined"], ["hired", "Hired"], ["declined", "Declined"],
] as const;

const event = z.object({
  id: z.number().int().positive(), stage: z.string(), created_at: z.string(),
  interview_at: z.string().nullable(), details: z.string().nullable(), private_notes: z.string().nullable().optional(),
});
export const hiringHistory = z.array(event);
export type HiringEvent = z.infer<typeof event>;

export const hiringDateTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
});
