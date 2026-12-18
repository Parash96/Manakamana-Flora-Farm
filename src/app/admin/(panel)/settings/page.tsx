import { getStore } from "@/data/store";
import { loadEffectiveCreds } from "@/lib/adminCreds";
import { AccountForm } from "../../_components/AccountForm";
import { SettingsForm } from "../../_components/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const settings = await getStore().getSettings();
  const telegramConfigured = !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID;
  const account = (await loadEffectiveCreds())?.creds;
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">Settings</h1>
      <SettingsForm settings={settings} telegramConfigured={telegramConfigured} />
      {account && <AccountForm username={account.username} email={account.email} />}
    </div>
  );
}
