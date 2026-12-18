import { getStore } from "@/data/store";
import { SettingsForm } from "../../_components/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const settings = await getStore().getSettings();
  const telegramConfigured = !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID;
  return (
    <div className="space-y-4">
      <SettingsForm settings={settings} telegramConfigured={telegramConfigured} />
    </div>
  );
}
