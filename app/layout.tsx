import type { Metadata } from "next";
import { Header, Footer } from "@/components/shell";
import { WebsiteIntro } from "@/components/website-intro";
import "./globals.css";
import "./reppd-readability.css";
const siteDescription =
  "Book 1:1 calls and request personalised training plans or monthly coaching from elite runners on REPPD.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.REPPD_SITE_URL || "https://www.reppd.xyz"),
  title: {
    default: "REPPD",
    template: "%s — REPPD",
  },
  description: siteDescription,
  robots: { index: true, follow: true },
  openGraph: {
    title: "REPPD",
    description: siteDescription,
    url: "https://www.reppd.xyz",
    siteName: "REPPD",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "REPPD",
    description: siteDescription,
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB" data-scroll-behavior="smooth">
      <body style={{ backgroundColor: "#000000", color: "#ffffff" }}>
        <WebsiteIntro>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </WebsiteIntro>
      </body>
    </html>
  );
}
