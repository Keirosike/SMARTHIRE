import type { ReactNode } from "react";
import { requireRole, type Role } from "@/lib/auth/session";
import { Logo } from "@/components/shared/Logo";
import { SignOutForm } from "./SignOutForm";

export async function PortalLayout({ role, children }: { role: Role; children: ReactNode }) {
  await requireRole(role);
  return (
    <section>
      <header className="site-header portal-site-header">
        <div className="wrap portal-header">
          <Logo />
          <SignOutForm />
        </div>
      </header>
      {children}
    </section>
  );
}
