import { t } from "@/i18n/t";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <h1 className="font-heading text-5xl text-cream">
        {t("common.heroTitle", "en")}
      </h1>
    </main>
  );
}
