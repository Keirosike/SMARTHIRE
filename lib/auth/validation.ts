import { z } from "zod";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH } from "./password-policy";

export const email = z.string().trim().max(254).pipe(z.email("Enter a valid email address."));
export const displayName = z.string().trim().min(1, "Enter your name.").max(120, "Use 120 characters or fewer.");

const symbol = new RegExp("[\\p{P}\\p{S}]", "u");
const newPassword = z.string()
  .min(PASSWORD_MIN_LENGTH, PASSWORD_HINT)
  .refine((value) => /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && symbol.test(value), PASSWORD_HINT)
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use a shorter password.");

const passwordFields = z.object({ password: newPassword, confirmPassword: z.string() });
const passwordsMatch = ({ password, confirmPassword }: z.infer<typeof passwordFields>) =>
  password === confirmPassword;
const confirmationError = { path: ["confirmPassword"], message: "The passwords must match." };

export const registration = passwordFields.extend({ email, displayName }).refine(passwordsMatch, confirmationError);
export const recoveryPassword = passwordFields.refine(passwordsMatch, confirmationError);
export const credentials = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(1024, "Use a shorter password."),
});

export const recoveryLink = z.object({
  token_hash: z.string().min(1).max(512).regex(/^[a-zA-Z0-9_-]+$/),
  type: z.literal("recovery"),
});

export const signupCode = z.string().regex(/^\d{6}$/, "Enter the six-digit code.");

export type AuthFormState = {
  error?: string;
  message?: string;
  fields?: Partial<Record<"email" | "displayName" | "password" | "confirmPassword" | "authenticatorCode", string[]>>;
};
