"use client";

import { useEffect, useState } from "react";
import styles from "./prelaunch.module.css";

const launchAt = new Date("2026-12-05T00:00:00-05:00").getTime();
const microLines = [
  "ONE-TO-ONE CALLS WITH PROFESSIONAL ATHLETES.",
  "TALK NUTRITION, TRAINING PLANS, RACE DAY.",
  "TALK TRAINING, RACING, AND WHAT COMES NEXT.",
  "ASK ABOUT THE WORK BEHIND THE RESULTS.",
];

function daysUntilLaunch() {
  return Math.max(0, Math.ceil((launchAt - Date.now()) / 86_400_000));
}

export function PrelaunchDetails() {
  const [activeLine, setActiveLine] = useState(0);
  const [daysLeft, setDaysLeft] = useState(30);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lineTimer = motion.matches ? undefined : window.setInterval(() => {
      setActiveLine((index) => (index + 1) % microLines.length);
    }, 5000);
    const countdownTimer = window.setInterval(() => setDaysLeft(daysUntilLaunch()), 60_000);
    setDaysLeft(daysUntilLaunch());
    return () => {
      if (lineTimer) window.clearInterval(lineTimer);
      window.clearInterval(countdownTimer);
    };
  }, []);

  return (
    <div className={styles.details}>
      <p className={styles.microLine} key={activeLine}>{microLines[activeLine]}</p>
      <p className={styles.countdown}>
        <span className={styles.countdownNumber}>{daysLeft}</span>
        <span>DAYS TILL LAUNCH</span>
      </p>
    </div>
  );
}
