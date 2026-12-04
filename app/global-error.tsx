"use client";

import "./globals.css";
import { RouteError } from "@/components/shared/RouteError";

export default function GlobalError({ reset }: { reset: () => void }) {
  return <html lang="en"><body><RouteError reset={reset} /></body></html>;
}
