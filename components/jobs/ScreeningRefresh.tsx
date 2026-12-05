"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

export function ScreeningRefresh({ retryAt }: { retryAt?: string } = {}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();

  useEffect(() => {
    const delay = retryAt ? Math.max(10_000, Math.min(60_000, Date.parse(retryAt) - Date.now())) : 10_000;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && !refreshing && !document.querySelector("dialog[open], form[aria-busy='true']")) {
        startTransition(() => router.refresh());
      }
    }, delay);
    return () => window.clearInterval(interval);
  }, [refreshing, retryAt, router]);

  return null;
}
