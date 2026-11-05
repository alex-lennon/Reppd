"use client";

import { useEffect, useState } from "react";
import styles from "./prelaunch.module.css";

const microLines = [
  "ONE-TO-ONE CALLS WITH OLYMPIANS.",
  "TALK NUTRITION, TRAINING PLANS, RACE DAY.",
  "TALK TRAINING, RACING, AND WHAT COMES NEXT.",
  "ASK ABOUT THE WORK BEHIND THE RESULTS.",
];

export function PrelaunchDetails() {
  const [activeLine, setActiveLine] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lineTimer = motion.matches ? undefined : window.setInterval(() => {
      setActiveLine((index) => (index + 1) % microLines.length);
    }, 5000);
    return () => {
      if (lineTimer) window.clearInterval(lineTimer);
    };
  }, []);

  return (
    <div className={styles.details}>
      <p className={styles.microLine} key={activeLine}>{microLines[activeLine]}</p>
    </div>
  );
}
