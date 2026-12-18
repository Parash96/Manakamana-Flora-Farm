import Link from "next/link";

/** A row of links that works like a segmented control (server-driven filters: the URL is the state). */
export function Segmented({ label, items, current }: { label: string; items: { key: string; label: string; href: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-xl border border-base/15 bg-white p-1">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={current === i.key ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base ${
            current === i.key ? "bg-base text-cream" : "text-base/80 hover:bg-base/5"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
