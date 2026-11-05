"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./prelaunch.module.css";

const marks = [
  "/images/app-brand/reppd-camo-wordmark.jpg",
  "/images/app-brand/reppd-red-star-wordmark.jpg",
  "/images/app-brand/reppd-crt-gold.jpg",
  "/images/app-brand/reppd-white-wordmark.jpg",
];

export function PrelaunchVisuals() {
  const [active, setActive] = useState(0);
  const [glitching, setGlitching] = useState(false);
  const cursorGlow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const timers: number[] = [];
    let rotation: number | undefined;
    let reveal: number | undefined;

    const swap = () => {
      setGlitching(true);
      timers.push(window.setTimeout(() => {
        setActive((index) => (index + 1) % marks.length);
        timers.push(window.setTimeout(() => setGlitching(false), 220));
      }, 100));
    };

    if (!motion.matches) {
      setGlitching(true);
      reveal = window.setTimeout(() => setGlitching(false), 220);
      rotation = window.setInterval(swap, 7000);
    }

    if (!motion.matches && finePointer.matches && cursorGlow.current) {
      const glow = cursorGlow.current;
      const onMove = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        glow.style.setProperty("--cursor-x", `${event.clientX}px`);
        glow.style.setProperty("--cursor-y", `${event.clientY}px`);
        glow.classList.add(styles.cursorGlowVisible);
      };
      const onLeave = () => glow.classList.remove(styles.cursorGlowVisible);
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      return () => {
        if (rotation) window.clearInterval(rotation);
        if (reveal) window.clearTimeout(reveal);
        timers.forEach(window.clearTimeout);
        window.removeEventListener("pointermove", onMove);
        document.documentElement.removeEventListener("pointerleave", onLeave);
      };
    }

    return () => {
      if (rotation) window.clearInterval(rotation);
      if (reveal) window.clearTimeout(reveal);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  return (
    <>
      <div className={`${styles.logo} ${glitching ? styles.logoGlitch : ""}`} role="img" aria-label="REPPD" aria-live="off">
        {marks.map((src, index) => (
          <img
            key={src}
            className={`${styles.logoLayer} ${index === active ? styles.logoActive : ""}`}
            src={src}
            alt=""
            aria-hidden="true"
          />
        ))}
      </div>
      <div ref={cursorGlow} className={styles.cursorGlow} aria-hidden="true" />
    </>
  );
}
