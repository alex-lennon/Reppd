"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/auth/actions";
export function Logo() {
  return (
    <span className="logo-wordmark" aria-label="REPPD">
      reppd
    </span>
  );
}
type AuthState = "signed-in" | "signed-out" | "unknown";

export function Header({ authState }: { authState: AuthState }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const signedIn = authState === "signed-in";
  const mobileLinks = [
    ["/athletes", "Find an athlete"],
    ["/#how-it-works", "How it works"],
    ["/dashboard", "My account"],
    ...(authState === "signed-out"
      ? [
          ["/login", "Log in"],
          ["/signup", "Join REPPD"],
        ]
      : []),
  ];
  return (
    <>
      <header className="site-header">
        <Link href="/" aria-label="REPPD home" onClick={() => setOpen(false)}>
          <Logo />
        </Link>
        <form className="header-search" action="/athletes" role="search">
          <span aria-hidden="true">⌕</span>
          <input name="q" type="search" placeholder="Search athletes" aria-label="Search athletes" />
          <button type="submit">SEARCH</button>
        </form>
        <nav aria-label="Main navigation" className="desktop-nav">
          <Link
            aria-current={path.startsWith("/athletes") ? "page" : undefined}
            href="/athletes"
          >
            Find an athlete
          </Link>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/dashboard">My account</Link>
        </nav>
        <div className="header-account">
          {authState === "signed-out" && (
            <>
              <Link href="/login">Log in</Link>
              <Link className="button light small" href="/signup">
                Join REPPD <span>↗</span>
              </Link>
            </>
          )}
          {signedIn && (
            <>
              <Link className="button light small" href="/dashboard">
                Your account <span>↗</span>
              </Link>
              <form action={signOut}>
                <button className="button light small">Log out</button>
              </form>
            </>
          )}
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
      <nav className="market-nav" aria-label="Browse REPPD">
        <Link href="/athletes">ALL ATHLETES</Link>
        <Link href="/athletes?event=800m%20%26%201500m">800M / 1500M</Link>
        <Link href="/athletes?event=5K%20%26%2010K">5K / 10K</Link>
        <Link href="/athletes?event=Cross%20country">CROSS COUNTRY</Link>
        <Link href="/athletes?event=Half%20%26%20marathon">HALF / MARATHON</Link>
        <Link href="/#how-it-works">HOW IT WORKS</Link>
        <Link href="/athletes">EDITORIAL</Link>
      </nav>
      <div className="promo-strip" aria-label="REPPD announcement">
        <div className="promo-track">
          <div className="promo-sequence">
            <span>ONE-TO-ONE TIME WITH PROFESSIONAL ATHLETES</span>
            <Link href="/athletes">FIND YOUR ATHLETE ↗</Link>
            <span>BOOK A SESSION THIS WEEK</span>
          </div>
          <div className="promo-sequence" aria-hidden="true">
            <span>ONE-TO-ONE TIME WITH PROFESSIONAL ATHLETES</span>
            <Link href="/athletes" tabIndex={-1}>FIND YOUR ATHLETE ↗</Link>
            <span>BOOK A SESSION THIS WEEK</span>
          </div>
          <div className="promo-sequence" aria-hidden="true">
            <span>ONE-TO-ONE TIME WITH PROFESSIONAL ATHLETES</span>
            <Link href="/athletes" tabIndex={-1}>FIND YOUR ATHLETE ↗</Link>
            <span>BOOK A SESSION THIS WEEK</span>
          </div>
          <div className="promo-sequence" aria-hidden="true">
            <span>ONE-TO-ONE TIME WITH PROFESSIONAL ATHLETES</span>
            <Link href="/athletes" tabIndex={-1}>FIND YOUR ATHLETE ↗</Link>
            <span>BOOK A SESSION THIS WEEK</span>
          </div>
        </div>
      </div>
      {open && (
        <nav
          id="mobile-nav"
          className="mobile-nav"
          aria-label="Mobile navigation"
        >
          {mobileLinks.map(([url, label]) => (
            <Link key={url} href={url} onClick={() => setOpen(false)}>
              {label}
              {url !== "/dashboard" && <span>↗</span>}
            </Link>
          ))}
          {signedIn && (
            <form action={signOut}>
              <button type="submit">Log out</button>
            </form>
          )}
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
        <div className="footer-links">
          <Link href="/athletes" className="text-link">Find your athlete ↗</Link>
          <Link href="/#how-it-works" className="text-link">How it works ↗</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} REPPD</span>
        <span>
          <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link> ·{" "}
          <Link href="/safety">Safety</Link> · Secure Stripe payments
        </span>
      </div>
    </footer>
  );
}
