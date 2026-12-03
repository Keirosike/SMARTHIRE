import Link from "next/link";
import { Search } from "lucide-react";
import { controlClass } from "@/components/shared/Workspace";
import { employmentTypes, workArrangements } from "@/lib/jobs/metadata";
import { jobFilters } from "@/lib/jobs/search";

export function JobSearch({ filters }: { filters?: ReturnType<typeof jobFilters> }) {
  return <form action="/jobs" role="search" aria-label="Search jobs" className="space-y-3">
    <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Keyword
        <input name="q" type="search" maxLength={100} defaultValue={filters?.q} placeholder="Job title or company" className={controlClass} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Location
        <input name="location" type="search" maxLength={100} defaultValue={filters?.location} placeholder="City or region" className={controlClass} />
      </label>
      <button className="button primary gap-2"><Search size={17} aria-hidden="true" />Find jobs</button>
    </div>
    {filters && <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Required skill
        <input name="skill" type="search" maxLength={80} defaultValue={filters.skill} placeholder="e.g. Excel" className={controlClass} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Employment type
        <select name="type" defaultValue={filters.type} className={controlClass}>
          <option value="">Any type</option>{employmentTypes.map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Work arrangement
        <select name="arrangement" defaultValue={filters.arrangement} className={controlClass}>
          <option value="">Any arrangement</option>{workArrangements.map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Sort by
        <select name="sort" defaultValue={filters.sort} className={controlClass}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
        <button className="button outline">Apply filters</button>
        <Link className="button outline" href="/jobs">Clear filters</Link>
      </div>
    </div>}
  </form>;
}
