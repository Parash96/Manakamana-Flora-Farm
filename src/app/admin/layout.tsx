import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin · Manakamana Flora Farm",
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-cream text-base">{children}</div>;
}
