export function ProfileIdentity({ name, headline, location, headingId }: {
  name: string;
  headline?: string | null;
  location?: string | null;
  headingId?: string;
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  return <div>
    <div aria-hidden="true" className="h-14 rounded-t-lg bg-gradient-to-r from-hire-dark to-hire" />
    <div className="px-4 pb-4">
      <span aria-hidden="true" className="relative -mt-6 grid size-12 place-items-center rounded-full border-2 border-white bg-hire-pale text-base font-semibold text-hire-dark">
        {initials}
      </span>
      <h2 id={headingId} className="mt-2 text-xl font-semibold">{name}</h2>
      {headline && <p className="mt-1">{headline}</p>}
      {location && <p className="muted mt-1 text-sm">{location}</p>}
    </div>
  </div>;
}
