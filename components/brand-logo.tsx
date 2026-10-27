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
    let glitchTimer: number | undefined;
    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % marks.length);
      setIsGlitching(true);
      window.clearTimeout(glitchTimer);
      glitchTimer = window.setTimeout(() => setIsGlitching(false), 110);
    }, 5000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(glitchTimer);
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
