import type { Metadata } from "next";
import { BrandLogo } from "@/components/brand-logo";
import { PrelaunchSignup } from "./signup-form";
import styles from "./prelaunch.module.css";

export const metadata: Metadata = {
  title: "REPPD — Get the launch email",
  description: "Sign up for the REPPD launch email.",
  robots: { index: true, follow: true },
  openGraph: {
    title: "REPPD — Get the launch email",
    description: "Sign up for the REPPD launch email.",
    url: "https://www.reppd.xyz/prelaunch",
    siteName: "REPPD",
    type: "website",
  },
};

export default function PrelaunchPage() {
  return (
    <main className={styles.page} id="prelaunch-page">
      <div className={styles.content}>
        <BrandLogo className={styles.logo} />
        <PrelaunchSignup />
      </div>
    </main>
  );
}
