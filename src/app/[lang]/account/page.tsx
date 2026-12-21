import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { getStore } from "@/data/store";
import { accountOrders, type AccountOrder } from "@/lib/customerAccount";
import { getCustomer } from "@/lib/customerSession";
import { logoutAction } from "./actions";
import { ClaimForm, ProfileForm, ResendVerify } from "@/components/account/AuthForms";
import { OrderList } from "@/components/account/OrderList";
import { accGhost } from "@/components/account/ui";

// Per-customer: never cached, never prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("acct.metaAccount", isLang(lang) ? lang : "en"), robots: { index: false, follow: false } };
}

export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const me = await getCustomer();
  if (!me) redirect(`${localePath(lang, "/account/login")}?next=${encodeURIComponent(localePath(lang, "/account"))}`);
  let orders: AccountOrder[] = [];
  let phone = "";
  try {
    orders = await accountOrders(me.id);
    phone = (await getStore().getCustomerById(me.id))?.phone ?? "";
  } catch {
    /* the page still renders; orders show as empty */
  }
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-display-3 text-cream">{t("acct.hello", lang, { name: me.name })}</h1>
          <p className="mt-2 text-cream/70">{me.email}</p>
        </div>
        <form action={logoutAction}>
          <input type="hidden" name="lang" value={lang} />
          <button type="submit" className={accGhost}>
            {t("acct.logout", lang)}
          </button>
        </form>
      </header>
      {!me.verified ? (
        <div className="mb-10 max-w-xl">
          <ResendVerify lang={lang} email={me.email} />
        </div>
      ) : null}
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="orders-h">
          <h2 id="orders-h" className="display mb-5 text-title text-cream">
            {t("acct.ordersTitle", lang)}
          </h2>
          <OrderList orders={orders} lang={lang} />
        </section>
        <div className="space-y-12">
          <section aria-labelledby="claim-h">
            <h2 id="claim-h" className="display mb-2 text-title text-cream">
              {t("acct.claimTitle", lang)}
            </h2>
            <p className="mb-5 text-sm text-cream/70">{t("acct.claimLead", lang)}</p>
            {me.verified ? null : (
              <div className="mb-5">
                <ResendVerify lang={lang} email={me.email} />
              </div>
            )}
            <ClaimForm lang={lang} />
          </section>
          <section aria-labelledby="profile-h">
            <h2 id="profile-h" className="display mb-5 text-title text-cream">
              {t("acct.profileTitle", lang)}
            </h2>
            <ProfileForm lang={lang} name={me.name} phone={phone} />
          </section>
        </div>
      </div>
    </div>
  );
}
