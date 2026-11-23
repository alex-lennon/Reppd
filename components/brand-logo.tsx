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
  const [isFastRotating, setIsFastRotating] = useState(true);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) {
      setIsFastRotating(false);
      return;
    }
    const timers: number[] = [];
    let interval: number | undefined;
    const rotate = () => {
      setIsGlitching(true);
      timers.push(window.setTimeout(() => {
        setActive((current) => (current + 1) % marks.length);
        timers.push(window.setTimeout(() => setIsGlitching(false), 130));
      }, 90));
    };
    interval = window.setInterval(() => {
      setActive((current) => (current + 1) % marks.length);
    }, 120);
    const settle = window.setTimeout(() => {
      window.clearInterval(interval);
      setIsFastRotating(false);
      interval = window.setInterval(rotate, 5000);
    }, 5000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(settle);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  return (
    <span className={`brand-logo${isFastRotating ? " is-fast-rotating" : ""}${isGlitching ? " is-glitching" : ""} ${className}`} role="img" aria-label="REPPD">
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
