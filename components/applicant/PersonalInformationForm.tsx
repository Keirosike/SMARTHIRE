import { savePersonal } from "@/app/applicant/actions";
import type { EntryValues } from "@/lib/applicant/profile";
import { ProfileForm, type ProfileField } from "./ProfileForm";

const fields: ProfileField[] = [
  { name: "display_name", label: "Display name", required: true, maxLength: 120 },
  { name: "headline", label: "Professional headline", required: true, maxLength: 120 },
  { name: "location", label: "City or region", required: true, maxLength: 120 },
  { name: "phone", label: "Phone number", type: "tel", maxLength: 40 },
  { name: "summary", label: "Professional summary", type: "textarea", maxLength: 2000 },
];

export function PersonalInformationForm({ values, email }: { values: EntryValues; email?: string }) {
  return <>
    <ProfileForm action={savePersonal} fields={fields} values={values} label="Save personal information" />
    {email && <p className="muted mt-3 text-sm">Sign-in email · {email}</p>}
  </>;
}
