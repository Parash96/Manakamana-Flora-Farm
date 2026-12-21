import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { mailConfigured } from "@/lib/mail";
import { AccountCard, Notice, accLink } from "@/components/account/ui";
import { ForgotForm } from "@/components/account/AuthForms";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/forgot">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("acct.metaForgot", isLang(lang) ? lang : "en"), robots: { index: false, follow: false } };
}

export default async function ForgotPage({ params }: PageProps<"/[lang]/account/forgot">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <AccountCard title={t("acct.forgotTitle", lang)} lead={t("acct.forgotLead", lang)}>
      {mailConfigured() ? <ForgotForm lang={lang} /> : <Notice kind="error">{t("acct.noMailService", lang)}</Notice>}
      <p className="text-center text-sm">
        <Link href={localePath(lang, "/account/login")} className={accLink}>
          {t("acct.backToLogin", lang)}
        </Link>
      </p>
    </AccountCard>
  );
}
