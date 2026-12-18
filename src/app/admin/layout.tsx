import type { Metadata } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Admin · Plant House Manakamana Nursery",
  robots: { index: false, follow: false },
};

/** Root layout for the owner's admin (separate from the public [lang] root layout). */
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-cream text-base">
        <div className="min-h-dvh bg-cream text-base">{children}</div>
      </body>
    </html>
  );
}
