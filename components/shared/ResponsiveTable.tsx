import type { ReactNode } from "react";

export function ResponsiveTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
    <table aria-label={label} className="w-full text-left text-sm">
      <thead className="bg-slate-50 text-slate-700"><tr>{columns.map((column) =>
        <th key={column} className="px-4 py-3 font-semibold" scope="col">{column}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-200">{children}</tbody>
    </table>
  </div>;
}
