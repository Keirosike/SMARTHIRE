"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import type { AuthFormState } from "@/lib/auth/validation";

type Mode = "login" | "signup" | "forgot" | "reset";
const fields = {
  login: ["email", "password"],
  signup: ["displayName", "email", "password", "confirmPassword"],
  forgot: ["email"],
  reset: ["password", "confirmPassword"],
} as const;

const submitLabel = {
  login: "Sign in",
  signup: "Create applicant account",
  forgot: "Send reset link",
  reset: "Update password",
};

const labels = {
  displayName: "Display name",
  email: "Email address",
  password: "Password",
  confirmPassword: "Confirm password",
};

export function AuthForm({ mode, action, buttonLabel, requireAuthenticator }: {
  mode: Mode;
  action: (state: AuthFormState, data: FormData) => Promise<AuthFormState>;
  buttonLabel?: string;
  requireAuthenticator?: boolean;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const isNewPassword = mode === "signup" || mode === "reset";

  if (state.message) return <p className="auth-notice" role="status">{state.message}</p>;

  return (
    <form action={submit} className="auth-form">
      {state.error && <p className="auth-error" role="alert">{state.error}</p>}
      {mode === "reset" && requireAuthenticator && (
        <div className="auth-field">
          <label htmlFor="authenticatorCode">Authenticator code</label>
          <input id="authenticatorCode" name="authenticatorCode" inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6}" maxLength={6} required
            aria-invalid={!!state.fields?.authenticatorCode}
            aria-describedby={state.fields?.authenticatorCode ? "authenticator-code-error" : undefined} />
          {state.fields?.authenticatorCode && <p id="authenticator-code-error" className="auth-error" role="alert">{state.fields.authenticatorCode[0]}</p>}
        </div>
      )}
      {fields[mode].map((name) => {
        const passwordField = name === "password" || name === "confirmPassword";
        const showHint = name === "password" && isNewPassword;
        const error = state.fields?.[name]?.[0];
        const description = error ? `${name}-error` : showHint ? "password-hint" : undefined;
        return (
          <div className="auth-field" key={name}>
            <label htmlFor={name}>{labels[name]}</label>
            <div className={name === "password" ? "auth-password" : undefined}>
              <input
                id={name}
                name={name}
                {...(name === "email" ? {
                  value: email,
                  onChange: (event: React.ChangeEvent<HTMLInputElement>) => setEmail(event.target.value),
                } : name === "displayName" ? {
                  value: displayName,
                  onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDisplayName(event.target.value),
                } : {})}
                type={name === "email" ? "email" : passwordField && !showPassword ? "password" : "text"}
                autoComplete={passwordField ? isNewPassword ? "new-password" : "current-password" : name === "email" ? "email" : "nickname"}
                required
                maxLength={name === "displayName" ? 120 : name === "email" ? 254 : 1024}
                minLength={passwordField && isNewPassword ? PASSWORD_MIN_LENGTH : undefined}
                aria-invalid={error ? true : undefined}
                aria-describedby={description}
              />
              {name === "password" && (
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide passwords" : "Show passwords"}>
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              )}
            </div>
            {error && <p id={`${name}-error`} className="auth-error" role="alert">{error}</p>}
            {showHint && <p id="password-hint" className="muted">{PASSWORD_HINT}</p>}
          </div>
        );
      })}
      <button className="button primary" type="submit" disabled={pending}>{pending ? "Please wait…" : buttonLabel ?? submitLabel[mode]}</button>
    </form>
  );
}
