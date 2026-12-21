"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { UserIcon } from "./icons";

/**
 * "Log in" / "My account". Client-only on purpose: the header is shared by every static page, so it must not read
 * the session cookie on the server. The server sets a harmless non-httpOnly hint cookie (`mff_acct=1`, no personal
 * data) next to the real session, and this reads it after hydration.
 */
export function useAccountHint(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(/(?:^|;\s*)mff_acct=1(?:;|$)/.test(document.cookie));
  }, []);
  return on;
}

const cls = "relative inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition-colors duration-200 hover:bg-cream/10";

export function AccountLink({ lang }: { lang: Lang }) {
  const signedIn = useAccountHint();
  return (
    <Link
      href={localePath(lang, signedIn ? "/account" : "/account/login")}
      aria-label={t(signedIn ? "nav.myAccount" : "nav.account", lang)}
      title={t(signedIn ? "nav.myAccount" : "nav.account", lang)}
      className={cls}
    >
      <UserIcon width={22} height={22} />
      {signedIn ? <span aria-hidden="true" className="absolute top-2.5 right-2 h-2 w-2 rounded-full bg-leaf" /> : null}
    </Link>
  );
}

/** Text link for the mobile menu. */
export function AccountMenuItem({ lang, onClose, className }: { lang: Lang; onClose: () => void; className: string }) {
  const signedIn = useAccountHint();
  return (
    <Link href={localePath(lang, signedIn ? "/account" : "/account/login")} onClick={onClose} className={className}>
      {t(signedIn ? "nav.myAccount" : "nav.account", lang)}
    </Link>
  );
}
