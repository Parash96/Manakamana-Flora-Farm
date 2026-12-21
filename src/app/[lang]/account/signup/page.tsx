import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { getCustomer } from "@/lib/customerSession";
import { googleEnabled } from "@/lib/googleAuth";
import { safeNext } from "@/lib/safeNext";
import { AccountCard, accLink } from "@/components/account/ui";
import { GoogleButton, SignupForm } from "@/components/account/AuthForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/signup">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("acct.metaSignup", isLang(lang) ? lang : "en"), robots: { index: false, follow: false } };
}

export default async function SignupPage({ params, searchParams }: PageProps<"/[lang]/account/signup">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const raw = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  const next = safeNext(raw, lang);
  if (await getCustomer()) redirect(next);
  const nextParam = raw ? next : undefined;
  return (
    <AccountCard title={t("acct.signupTitle", lang)} lead={t("acct.signupLead", lang)}>
      <SignupForm lang={lang} next={nextParam} />
      {googleEnabled() ? (
        <>
          <p className="text-center text-sm text-cream/60">{t("acct.or", lang)}</p>
          <GoogleButton lang={lang} next={nextParam} />
        </>
      ) : null}
      <p className="text-center text-sm text-cream/75">
        {t("acct.haveAccount", lang)}{" "}
        <Link href={localePath(lang, "/account/login")} className={accLink}>
          {t("acct.login", lang)}
        </Link>
      </p>
    </AccountCard>
  );
}
