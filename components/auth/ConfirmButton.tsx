"use client";

import { useFormStatus } from "react-dom";

export function ConfirmButton() {
  const { pending } = useFormStatus();
  return <button type="submit" className="button primary" disabled={pending}>{pending ? "Verifying…" : "Continue"}</button>;
}
