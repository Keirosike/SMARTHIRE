"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

export function ScreeningRefresh() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && !refreshing && !document.querySelector("dialog[open], form[aria-busy='true']")) {
        startTransition(() => router.refresh());
      }
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [refreshing, router]);

  return null;
}
