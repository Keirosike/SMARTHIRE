"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const profileSections = ["#personal", "#education", "#experience", "#skills", "#resume"];

export function LegacyProfileLink() {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash;
    if (profileSections.includes(hash)) router.replace("/applicant/profile" + hash);
  }, [router]);
  return null;
}
