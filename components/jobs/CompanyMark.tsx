"use client";

import Image from "next/image";
import { Building2 } from "lucide-react";
import { useState } from "react";

export function CompanyMark({ jobId, showLogo }: { jobId: string; showLogo: boolean }) {
  const [failed, setFailed] = useState(false);
  return <span className="grid size-11 shrink-0 place-items-center rounded-md border border-slate-200 bg-slate-50 text-blue-900" aria-hidden="true">
    {showLogo && !failed ? <Image src={"/jobs/" + jobId + "/logo"} width={40} height={40} alt="" unoptimized
      className="size-10 object-contain" onError={() => setFailed(true)} /> : <Building2 size={21} />}
  </span>;
}
