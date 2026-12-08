import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/lib/actor";
import { Nav, Footer, WalletPicker } from "@/components/Nav";

export const metadata: Metadata = {
  title: { default: "Demurrage: put a ceiling on your perp borrow bill", template: "%s · Demurrage" },
  description: "Jupiter traders cap their perp borrow fee with PREDICT pm-AMM group markets. A program reads Jupiter's own interest index to settle, so the hedge pays on exactly what the trader was billed, with nobody resolving by hand.",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { themeColor: "#F2F0EB", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">Skip to content</a>
        <Providers>
          <Nav />
          <main id="main" className="relative z-10">{children}</main>
          <Footer />
          <WalletPicker />
        </Providers>
      </body>
    </html>
  );
}
