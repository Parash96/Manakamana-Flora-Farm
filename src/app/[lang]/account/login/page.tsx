import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { getCustomer } from "@/lib/customerSession";
import { googleEnabled } from "@/lib/googleAuth";
import { safeNext } from "@/lib/safeNext";
import { AccountCard, Notice, accLink } from "@/components/account/ui";
import { GoogleButton, LoginForm } from "@/components/account/AuthForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/login">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("acct.metaLogin", isLang(lang) ? lang : "en"), robots: { index: false, follow: false } };
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[lang]/account/login">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  const next = safeNext(one("next"), lang);
  if (await getCustomer()) redirect(next);
  const google = googleEnabled();
  const nextParam = one("next") ? next : undefined;
  return (
    <AccountCard title={t("acct.loginTitle", lang)} lead={t("acct.loginLead", lang)}>
      {one("reset") ? <Notice kind="ok">{t("acct.resetDone", lang)}</Notice> : null}
      {one("error") === "google" ? <Notice kind="error">{t("acct.googleFailed", lang)}</Notice> : null}
      <LoginForm lang={lang} next={nextParam} />
      {google ? (
        <>
          <p className="text-center text-sm text-cream/60">{t("acct.or", lang)}</p>
          <GoogleButton lang={lang} next={nextParam} />
        </>
      ) : null}
      <p className="text-center text-sm text-cream/75">
        {t("acct.noAccount", lang)}{" "}
        <Link href={`${localePath(lang, "/account/signup")}${nextParam ? `?next=${encodeURIComponent(nextParam)}` : ""}`} className={accLink}>
          {t("acct.signup", lang)}
        </Link>
      </p>
    </AccountCard>
  );
}
