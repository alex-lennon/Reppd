import type { Metadata } from "next";
import { PrelaunchSignup } from "./signup-form";
import styles from "./prelaunch.module.css";

export const metadata: Metadata = {
  title: "Get the launch email",
  description: "Get the first word when REPPD launches.",
  robots: { index: true, follow: true },
  openGraph: {
    title: "REPPD is nearly here",
    description: "Get the first word when REPPD launches.",
    url: "https://www.reppd.xyz/prelaunch",
    siteName: "REPPD",
    type: "website",
  },
};

export default function PrelaunchPage() {
  return (
    <section className={styles.page} id="prelaunch-page">
      <div className={styles.content}>
        <p className={styles.eyebrow}>A new way to get closer to the sport</p>
        <img
          className={styles.wordmark}
          src="/images/reppd-logo.png"
          alt="REPPD"
          width="520"
          height="260"
        />
        <h1>
          THE NEXT MOVE
          <br />
          IS YOURS.
        </h1>
        <p className={styles.intro}>
          One-to-one conversations with the athletes who know what it takes.
          Get an email when REPPD goes live.
        </p>
        <PrelaunchSignup />
        <p className={styles.note}>JUST THE LAUNCH EMAIL. NOTHING ELSE.</p>
      </div>
      <span className={styles.cornerLabel}>REPPD.xyz · COMING SOON</span>
    </section>
  );
}
