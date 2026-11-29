import type { ReactNode } from "react";
import { Logo } from "@/components/shared/Logo";

export function AuthPanel({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="auth-page">
      <section className="auth-panel" aria-labelledby="auth-title">
        <Logo />
        <h1 id="auth-title">{title}</h1>
        <p className="muted">{description}</p>
        {children}
      </section>
    </main>
  );
}
