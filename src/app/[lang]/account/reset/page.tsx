import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { isCustomerResetTokenValid } from "@/lib/customerAccount";
import { AccountCard, Notice, accButton } from "@/components/account/ui";
import { ResetForm } from "@/components/account/AuthForms";

export const dynamic = "force-dynamic";
// The token is in the URL: never leak it through the Referer header. Opening this page does NOT use up the token
// (mail scanners prefetch links); only submitting the new password does.
export async function generateMetadata({ params }: PageProps<"/[lang]/account/reset">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("acct.metaReset", isLang(lang) ? lang : "en"), referrer: "no-referrer", robots: { index: false, follow: false } };
}

export default async function ResetPage({ params, searchParams }: PageProps<"/[lang]/account/reset">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const token = (Array.isArray(sp.token) ? sp.token[0] : sp.token) ?? "";
  const valid = await isCustomerResetTokenValid(token);
  return (
    <AccountCard title={t("acct.resetTitle", lang)}>
      {valid ? (
        <ResetForm lang={lang} token={token} />
      ) : (
        <>
          <Notice kind="error">{t("acct.resetBad", lang)}</Notice>
          <Link href={localePath(lang, "/account/forgot")} className={accButton}>
            {t("acct.resetNew", lang)}
          </Link>
        </>
      )}
    </AccountCard>
  );
}
