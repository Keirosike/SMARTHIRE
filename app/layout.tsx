import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export const metadata: Metadata = {
  icons: { icon: "/logos/smarthire.svg" },
  title: "SmartHire Agent | Smarter Hiring. Better Opportunities.",
  description: "Explore job opportunities and discover how SmartHire Agent helps hiring teams review job-related qualifications.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
