import type { Metadata } from "next";
import { PrelaunchSignup } from "./signup-form";
import { PrelaunchVisuals } from "./prelaunch-visuals";
import { PrelaunchDetails } from "./prelaunch-details";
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
      <PrelaunchVisuals />
      <section className={styles.content} aria-label="Get the REPPD launch email">
        <h1 className={styles.heading}><span className={styles.signal} aria-hidden="true" />COMING SOON.</h1>
        <PrelaunchSignup />
        <PrelaunchDetails />
      </section>
    </main>
  );
}
