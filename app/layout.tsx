import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { TopBar } from "@/components/TopBar";

export const metadata: Metadata = {
  title: "Painel de Relatórios — Meta",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Suspense>
          <TopBar />
        </Suspense>
        <main className="shell">{children}</main>
      </body>
    </html>
  );
}
