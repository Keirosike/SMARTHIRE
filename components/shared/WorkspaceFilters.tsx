import Link from "next/link";
import { controlClass, Panel } from "./Workspace";

export function WorkspaceFilters({ href, q, status, options, label, extra, hidden }: {
  href: string; q: string; status: string; options: readonly (readonly [string, string])[]; label: string;
  extra?: React.ReactNode; hidden?: Record<string, string>;
}) {
  return <Panel className="workspace-filter">
    <form action={href} aria-label={label} className="flex flex-wrap items-end gap-3">
      {hidden && Object.entries(hidden).map(([name, value]) => <input type="hidden" key={name} name={name} value={value} />)}
      <label className="grid min-w-0 flex-[1_1_12rem] gap-1 text-sm font-semibold">Search
        <input type="search" name="q" maxLength={100} defaultValue={q} className={controlClass} />
      </label>
      {options.length > 0 && <label className="grid min-w-0 flex-[0_1_11rem] gap-1 text-sm font-semibold">Status
        <select name="status" defaultValue={status} className={controlClass}>
          <option value="">All statuses</option>
          {options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </select>
      </label>}
      {extra}
      <div className="flex flex-wrap gap-2">
        <button className="button primary">Apply filters</button>
        <Link href={href} className="button outline">Clear</Link>
      </div>
    </form>
  </Panel>;
}
