"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function DashboardDisclosure({ label, children, defaultOpen = true }: { label: string; children: ReactNode; defaultOpen?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <div onKeyDown={(event) => {
      if (event.key === "Escape" && open && toggle.current?.getClientRects().length) {
        setOpen(false);
        toggle.current.focus();
      }
    }}>
      <div className="lg:hidden">
        <button ref={toggle} type="button" aria-expanded={open} aria-controls={id}
          onClick={() => setOpen(!open)} className="button outline w-full gap-2">
          <span className="mr-auto">{label}</span><ChevronDown size={16} aria-hidden className={open ? "rotate-180" : undefined} />
        </button>
      </div>
      <div id={id} className={open ? "mt-3 lg:mt-0" : "hidden lg:block"}>{children}</div>
    </div>
  );
}
