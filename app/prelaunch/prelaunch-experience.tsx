"use client";

import { useEffect, useState } from "react";
import { PrelaunchDetails } from "./prelaunch-details";
import { PrelaunchSignup } from "./signup-form";
import { PrelaunchVisuals } from "./prelaunch-visuals";
import styles from "./prelaunch.module.css";

type IntroPhase = "logo" | "black" | "revealed";

export function PrelaunchExperience() {
  const [introPhase, setIntroPhase] = useState<IntroPhase>("logo");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIntroPhase("revealed");
      return;
    }

    const blackout = window.setTimeout(() => setIntroPhase("black"), 1000);
    const reveal = window.setTimeout(() => setIntroPhase("revealed"), 1320);
    return () => {
      window.clearTimeout(blackout);
      window.clearTimeout(reveal);
    };
  }, []);

  return (
    <main
      className={`${styles.page} ${introPhase === "revealed" ? styles.pageRevealed : ""}`}
      id="prelaunch-page"
    >
      {introPhase !== "revealed" && (
        <div
          className={`${styles.introOverlay} ${introPhase === "black" ? styles.introLogoOut : ""}`}
          aria-hidden="true"
        >
          <img className={styles.introLogo} src="/images/app-brand/reppd-crt-gold.jpg" alt="" />
        </div>
      )}
      <PrelaunchVisuals />
      <section className={styles.content} aria-label="Get the REPPD launch email">
        <h1 className={styles.heading}>COMING SOON.</h1>
        <PrelaunchSignup />
        <PrelaunchDetails />
      </section>
    </main>
  );
}
