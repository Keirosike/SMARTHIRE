import { Panel } from "./Workspace";

export function Statistics({ items }: { items: readonly (readonly [string, number | null | undefined])[] }) {
  return <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
    {items.map(([label, value]) => <Panel key={label} className="border-t-2 border-t-blue-700">
      <dt className="muted text-sm font-medium">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-blue-950">{value?.toLocaleString("en-PH") ?? "—"}</dd>
    </Panel>)}
  </dl>;
}
