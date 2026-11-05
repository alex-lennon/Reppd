"use client";

import { useEffect, useState } from "react";
import styles from "./prelaunch.module.css";

const marks = [
  "/images/app-brand/reppd-camo-wordmark.jpg",
  "/images/app-brand/reppd-red-star-wordmark.jpg",
  "/images/app-brand/reppd-crt-gold.jpg",
  "/images/app-brand/reppd-white-wordmark.jpg",
];

const launchAt = new Date("2026-12-05T05:00:00-00:00");

export function PrelaunchVisuals() {
  const [active, setActive] = useState(0);
  const [glitching, setGlitching] = useState(true);
  const [daysLeft, setDaysLeft] = useState<number | null>(null);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timers: number[] = [];
    let fastRotation: number | undefined;
    let regularRotation: number | undefined;
    let intro: number | undefined;
    const swap = () => {
      setGlitching(true);
      timers.push(window.setTimeout(() => {
        setActive((index) => (index + 1) % marks.length);
        timers.push(window.setTimeout(() => setGlitching(false), 230));
      }, 100));
    };

    if (!motion.matches) {
      try {
        const played = sessionStorage.getItem("reppd-prelaunch-intro") === "played";
        sessionStorage.setItem("reppd-prelaunch-intro", "played");
        if (!played) {
          fastRotation = window.setInterval(swap, 500);
          intro = window.setTimeout(() => {
            if (fastRotation) window.clearInterval(fastRotation);
            setGlitching(false);
            regularRotation = window.setInterval(swap, 5000);
          }, 1450);
        } else {
          setGlitching(false);
          regularRotation = window.setInterval(swap, 5000);
        }
      } catch {
        setGlitching(false);
        regularRotation = window.setInterval(swap, 5000);
      }
    }

    const tick = window.setInterval(() => {
      setDaysLeft(Math.max(0, Math.ceil((launchAt.getTime() - Date.now()) / 86_400_000)));
    }, 60_000);
    setDaysLeft(Math.max(0, Math.ceil((launchAt.getTime() - Date.now()) / 86_400_000)));
    return () => {
      if (fastRotation) window.clearInterval(fastRotation);
      if (regularRotation) window.clearInterval(regularRotation);
      if (intro) window.clearTimeout(intro);
      window.clearInterval(tick);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  return (
    <>
      <div className={styles.logo} role="img" aria-label="REPPD" aria-live="off">
        {marks.map((src, index) => (
          <img
            key={src}
            className={`${styles.logoLayer} ${index === active ? styles.logoActive : ""} ${glitching ? styles.logoGlitch : ""}`}
            src={src}
            alt=""
            aria-hidden="true"
          />
        ))}
      </div>
      <p className={styles.countdown} aria-live="polite">
        <span className={styles.countdownNumber}>{daysLeft ?? 30}</span>
        <span className={styles.countdownLabel}>DAYS TILL LAUNCH</span>
      </p>
    </>
  );
}
