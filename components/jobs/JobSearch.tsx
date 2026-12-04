import Link from "next/link";
import { Search } from "lucide-react";
import { controlClass } from "@/components/shared/Workspace";
import { employmentTypes, workArrangements } from "@/lib/jobs/metadata";
import { publicJobPageSizes, type jobFilters } from "@/lib/jobs/search";

export function JobSearch({ filters, formId }: { filters?: ReturnType<typeof jobFilters>; formId?: string }) {
  return <form id={formId} action="/jobs" role="search" aria-label="Search jobs">
    <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Keyword
        <input name="q" type="search" maxLength={100} defaultValue={filters?.q} placeholder="Job title or company" className={controlClass} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Location
        <input name="location" type="search" maxLength={100} defaultValue={filters?.location} placeholder="City or region" className={controlClass} />
      </label>
      <button className="button primary gap-2"><Search size={17} aria-hidden="true" />Find jobs</button>
    </div>
  </form>;
}

export function JobFilters({ filters, formId }: { filters: ReturnType<typeof jobFilters>; formId: string }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Required skill
        <input form={formId} name="skill" type="search" maxLength={80} defaultValue={filters.skill} placeholder="e.g. Excel" className={controlClass} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Employment type
        <select form={formId} name="type" defaultValue={filters.type} className={controlClass}>
          <option value="">Any type</option>{employmentTypes.map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Work arrangement
        <select form={formId} name="arrangement" defaultValue={filters.arrangement} className={controlClass}>
          <option value="">Any arrangement</option>{workArrangements.map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Sort by
        <select form={formId} name="sort" defaultValue={filters.sort} className={controlClass}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">Jobs per page
        <select form={formId} name="size" defaultValue={filters.size} className={controlClass}>
          {publicJobPageSizes.map((size) => <option key={size}>{size}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1">
        <button form={formId} className="button outline">Apply filters</button>
        <Link className="button outline" href="/jobs">Clear filters</Link>
      </div>
    </div>;
}
