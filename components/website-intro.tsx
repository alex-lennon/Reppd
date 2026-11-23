"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import styles from "./website-intro.module.css";

type IntroPhase = "logo" | "black";

export function WebsiteIntro({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const skipIntro = pathname?.startsWith("/prelaunch") ?? false;
  const [phase, setPhase] = useState<IntroPhase>("logo");
  const [revealed, setRevealed] = useState(false);
  const hasPlayed = useRef(false);

  useEffect(() => {
    if (skipIntro) {
      setRevealed(true);
      return;
    }
    if (hasPlayed.current) {
      setRevealed(true);
      return;
    }
    hasPlayed.current = true;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRevealed(true);
      return;
    }

    const blackout = window.setTimeout(() => setPhase("black"), 1000);
    const reveal = window.setTimeout(() => setRevealed(true), 1320);
    return () => {
      window.clearTimeout(blackout);
      window.clearTimeout(reveal);
    };
  }, [skipIntro]);

  const showContent = skipIntro || revealed;

  return (
    <>
      <div
        className={`${styles.siteContent} ${showContent ? styles.siteContentVisible : ""}`}
        aria-hidden={!showContent}
      >
        {children}
      </div>
      {!skipIntro && !revealed && (
        <div
          className={`${styles.siteIntroOverlay} ${phase === "black" ? styles.siteIntroLogoOut : ""}`}
          aria-hidden="true"
        >
          <BrandLogo className={styles.siteIntroLogo} />
        </div>
      )}
    </>
  );
}
