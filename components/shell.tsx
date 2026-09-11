"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
export function Logo() {
  return (
    <span className="logo-crop">
      <img src="/images/reppd-logo.png" alt="REPPD" width="1774" height="887" />
    </span>
  );
}
export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="site-header">
        <Link href="/" aria-label="REPPD home" onClick={() => setOpen(false)}>
          <Logo />
        </Link>
        <nav aria-label="Main navigation" className="desktop-nav">
          <Link
            aria-current={path.startsWith("/athletes") ? "page" : undefined}
            href="/athletes"
          >
            Find an athlete
          </Link>
          <Link href="/#how-it-works">How it works</Link>
        </nav>
        <div className="header-account">
          <Link href="/login">Log in</Link>
          <Link className="button light small" href="/signup">
            Join REPPD <span>↗</span>
          </Link>
        </div>
        <button
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? "Close −" : "Menu +"}
        </button>
      </header>
      {open && (
        <nav
          id="mobile-nav"
          className="mobile-nav"
          aria-label="Mobile navigation"
        >
          {[
            ["/athletes", "Find an athlete"],
            ["/#how-it-works", "How it works"],
            ["/login", "Log in"],
            ["/signup", "Join REPPD"],
          ].map(([url, label]) => (
            <Link key={url} href={url} onClick={() => setOpen(false)}>
              {label}
              <span>↗</span>
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <Link href="/" aria-label="REPPD home">
          <Logo />
        </Link>
        <p>
          Good conversations.
          <br />
          Better running.
        </p>
        <Link href="/athletes" className="text-link">
          Find your athlete ↗
        </Link>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} REPPD</span>
        <span>Built around the long run.</span>
        <span>Stage 1 preview · Fictional athletes & sample prices</span>
      </div>
    </footer>
  );
}
