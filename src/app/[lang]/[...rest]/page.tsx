import { notFound } from "next/navigation";

/** Any unknown public path renders the localised not-found page inside the shell. */
export default function CatchAll(): never {
  notFound();
}
