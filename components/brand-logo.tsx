"use client";

import { useEffect, useState } from "react";

const marks = [
  "/images/app-brand/reppd-camo-wordmark.jpg",
  "/images/app-brand/reppd-red-star-wordmark.jpg",
  "/images/app-brand/reppd-crt-gold.jpg",
  "/images/app-brand/reppd-white-wordmark.jpg",
];

export function BrandLogo({ className = "" }: { className?: string }) {
  const [active, setActive] = useState(0);
  const [isGlitching, setIsGlitching] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;
    const timers: number[] = [];
    let interval: number | undefined;
    const rotate = (fast = false) => {
      setIsGlitching(true);
      timers.push(window.setTimeout(() => {
        setActive((current) => (current + 1) % marks.length);
        timers.push(window.setTimeout(() => setIsGlitching(false), fast ? 65 : 130));
      }, fast ? 45 : 90));
    };
    let playedIntro = false;
    try {
      playedIntro = sessionStorage.getItem("reppd-logo-intro") === "played";
      sessionStorage.setItem("reppd-logo-intro", "played");
    } catch { /* Rotation also works when browser storage is unavailable. */ }
    if (playedIntro) interval = window.setInterval(() => rotate(), 5000);
    else {
      interval = window.setInterval(() => rotate(true), 180);
      timers.push(window.setTimeout(() => {
        window.clearInterval(interval);
        interval = window.setInterval(() => rotate(), 5000);
      }, 3000));
    }
    return () => {
      window.clearInterval(interval);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  return (
    <span className={`brand-logo${isGlitching ? " is-glitching" : ""} ${className}`} role="img" aria-label="REPPD">
      {marks.map((src, index) => (
        <img
          key={src}
          src={src}
          alt=""
          aria-hidden="true"
          className={`brand-logo-mark mark-${["camo", "star", "gold", "white"][index]}${index === active ? " is-active" : ""}`}
        />
      ))}
    </span>
  );
}
