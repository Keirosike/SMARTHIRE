import type { ReactNode } from "react";
import { PortalLayout } from "@/components/auth/PortalLayout";

export default function Layout({ children }: { children: ReactNode }) {
  return <PortalLayout role="applicant">{children}</PortalLayout>;
}
