import type { Metadata } from "next";
import { Header, Footer } from "@/components/shell";
import { WebsiteIntro } from "@/components/website-intro";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.REPPD_SITE_URL || "https://www.reppd.xyz"),
  title: {
    default: "REPPD — Book time with an athlete.",
    template: "%s — REPPD",
  },
  description:
    "One-to-one conversations with professional athletes. Find your next step.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "REPPD — Book time with an athlete.",
    description:
      "One-to-one conversations with professional athletes. Find your next step.",
    url: "https://www.reppd.xyz",
    siteName: "REPPD",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "REPPD — Book time with an athlete.",
    description:
      "One-to-one conversations with professional athletes. Find your next step.",
  },
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let authState: "signed-in" | "signed-out" | "unknown" = "signed-out";
  if (accountsEnabled()) {
    authState = "unknown";
    try {
      const { data, error } = await (await accountClient()).auth.getUser();
      if (!error) authState = data.user ? "signed-in" : "signed-out";
    } catch {
      // Keep the neutral navigation while authentication is unavailable.
    }
  }

  return (
    <html lang="en-GB" data-scroll-behavior="smooth">
      <body style={{ backgroundColor: "#000000", color: "#ffffff" }}>
        <WebsiteIntro>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <Header authState={authState} />
          <main id="main">{children}</main>
          <Footer />
        </WebsiteIntro>
      </body>
    </html>
  );
}
