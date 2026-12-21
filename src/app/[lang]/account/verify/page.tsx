import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { verifyEmail } from "@/lib/customerAccount";
import { AccountCard, Notice, accButton } from "@/components/account/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[lang]/account/verify">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("acct.metaVerify", isLang(lang) ? lang : "en"), referrer: "no-referrer", robots: { index: false, follow: false } };
}

/** Verify-on-open is fine: the token is single use and only proves the inbox (it signs nobody in). */
export default async function VerifyPage({ params, searchParams }: PageProps<"/[lang]/account/verify">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const token = (Array.isArray(sp.token) ? sp.token[0] : sp.token) ?? "";
  const res = await verifyEmail(token);
  return (
    <AccountCard title={t("acct.verifyTitle", lang)}>
      <Notice kind={res.ok ? "ok" : "error"}>{res.ok ? t("acct.verifyOk", lang) : t("acct.verifyBad", lang)}</Notice>
      <Link href={localePath(lang, res.ok ? "/account" : "/account/login")} className={accButton}>
        {t(res.ok ? "acct.metaAccount" : "acct.login", lang)}
      </Link>
    </AccountCard>
  );
}
