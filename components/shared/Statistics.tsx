import { Panel } from "./Workspace";

export function Statistics({ items }: { items: readonly (readonly [string, number | null | undefined])[] }) {
  return <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
    {items.map(([label, value]) => <Panel key={label} className="p-3 sm:p-3">
      <dt className="muted text-sm font-medium">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-hire-dark">{value?.toLocaleString("en-PH") ?? "—"}</dd>
    </Panel>)}
  </dl>;
}
