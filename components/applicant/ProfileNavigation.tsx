"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Briefcase, Check, ClipboardCheck, FileText, GraduationCap, LockKeyhole, UserRound, Wrench } from "lucide-react";
import { DashboardDisclosure } from "@/components/shared/DashboardDisclosure";

const icons = { personal: UserRound, education: GraduationCap, experience: Briefcase, skills: Wrench, resume: FileText, review: ClipboardCheck };
type SectionId = keyof typeof icons;

export type ProfileSection = {
  id: SectionId;
  title: string;
  complete: boolean;
  content: ReactNode;
  optional?: boolean;
};

export function ProfileNavigation({ sections, completion }: { sections: ProfileSection[]; completion: number | null }) {
  const firstIncomplete = sections.findIndex(({ complete }) => !complete);
  const availableThrough = firstIncomplete === -1 ? sections.length - 1 : firstIncomplete;
  const defaultSection = sections[firstIncomplete === -1 ? 0 : firstIncomplete].id;
  const [selected, setSelected] = useState<SectionId>(defaultSection);
  const selectedIndex = sections.findIndex(({ id }) => id === selected);
  const index = selectedIndex <= availableThrough ? selectedIndex : availableThrough;
  const current = sections[index];
  const previous = sections[index - 1];
  const next = sections[index + 1];
  const content = useRef<HTMLDivElement>(null);
  const previousCompletion = useRef(sections.map(({ complete }) => complete));

  const goTo = useCallback((id: SectionId) => {
    if (window.location.hash !== `#${id}`) window.history.pushState(null, "", `#${id}`);
    setSelected(id);
    requestAnimationFrame(() => {
      content.current?.focus({ preventScroll: true });
      content.current?.scrollIntoView({ block: "nearest" });
    });
  }, []);

  useEffect(() => {
    function syncSection() {
      const hash = window.location.hash.slice(1);
      const requested = sections.findIndex(({ id }) => id === hash);
      const destination = requested >= 0 && requested <= availableThrough ? sections[requested].id : defaultSection;
      if (hash !== destination) window.history.replaceState(null, "", `#${destination}`);
      setSelected(destination);
    }
    syncSection();
    window.addEventListener("popstate", syncSection);
    window.addEventListener("hashchange", syncSection);
    return () => {
      window.removeEventListener("popstate", syncSection);
      window.removeEventListener("hashchange", syncSection);
    };
  }, [availableThrough, defaultSection, sections]);

  useEffect(() => {
    const justCompleted = !previousCompletion.current[index] && current.complete;
    previousCompletion.current = sections.map(({ complete }) => complete);
    if (justCompleted && next) goTo(next.id);
  }, [current.complete, goTo, index, next, sections]);

  function navigate(event: MouseEvent<HTMLAnchorElement>, id: SectionId) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    goTo(id);
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="card space-y-4 lg:sticky lg:top-24">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="completion-heading" className="text-sm font-bold">Profile completion</h2>
            {completion !== null && <span className="text-lg font-bold text-blue-800">{completion}%</span>}
          </div>
          {completion === null ? <p className="text-sm">Completion temporarily unavailable.</p> : (
            <progress className="h-2 w-full accent-blue-700" aria-labelledby="completion-heading" value={completion} max={100}>
              {completion}%
            </progress>
          )}
        </div>
        <DashboardDisclosure label="Profile steps">
        <nav aria-label="Applicant profile sections" className="grid gap-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-1">
          {sections.map(({ id, title, complete }, step) => {
            const Icon = icons[id];
            const isCurrent = id === current.id;
            const locked = step > availableThrough;
            const className = `flex min-h-11 items-center gap-2 rounded-lg border px-2 py-2 text-sm font-semibold leading-tight sm:px-3 ${isCurrent
              ? "border-blue-200 bg-blue-50 text-blue-900"
              : locked ? "border-transparent text-slate-500" : "border-transparent text-slate-700 hover:bg-slate-100"}`;
            const label = (
              <>
                <Icon size={17} className="shrink-0" aria-hidden="true" />
                <span>{title}</span>
                {locked ? <LockKeyhole size={14} role="img" aria-label="Locked" className="ml-auto shrink-0" /> :
                  complete && <Check size={15} role="img" aria-label="Complete" className="ml-auto shrink-0 text-blue-700" />}
              </>
            );
            return (
              locked ? <span key={id} aria-disabled="true" className={className}>{label}</span> :
                <a key={id} href={`#${id}`} aria-current={isCurrent ? "step" : undefined}
                  className={className} onClick={(event) => navigate(event, id)}>{label}</a>
            );
          })}
        </nav>
        </DashboardDisclosure>
      </aside>
      <div ref={content} tabIndex={-1} className="min-w-0 scroll-mt-24"
        role="region" aria-label={current.title}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="font-semibold text-blue-900" aria-live="polite">
            {firstIncomplete === -1 ? "Profile setup complete" : `Step ${index + 1} of ${sections.length}`}
          </p>
          {!current.complete && next && <p className="muted">{current.optional ? "You can skip this optional step." : "Complete this step to continue."}</p>}
        </div>
        {sections.map(({ id, content: panel }) => (
          <div key={id} hidden={current.id !== id}>{panel}</div>
        ))}
        <nav aria-label="Previous and next profile sections" className="mt-4 flex flex-wrap justify-between gap-2">
          {previous && <a className="button outline" href={`#${previous.id}`} onClick={(event) => navigate(event, previous.id)}>← {previous.title}</a>}
          {next && current.complete && <a className="button primary ml-auto" href={`#${next.id}`} onClick={(event) => navigate(event, next.id)}>Continue to {next.title} →</a>}
        </nav>
      </div>
    </div>
  );
}
