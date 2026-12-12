import Link from "next/link";
import type { ChecklistItem } from "../_lib/checklist";
import { card } from "./ui";

export function Checklist({ items }: { items: ChecklistItem[] }) {
  return (
    <section className={card} aria-labelledby="launch-heading">
      <h2 id="launch-heading" className="text-xl font-semibold">Launch checklist</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-base/80">Everything is filled in. The shop is ready to launch.</p>
      ) : (
        <ul className="mt-3 divide-y divide-base/10">
          {items.map((i) => (
            <li key={i.key}>
              <Link href={i.href} className="flex min-h-11 items-center gap-3 py-2 text-base font-medium hover:underline">
                <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-terracotta text-xs text-terracotta">!</span>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
