"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/auth/actions";
import { BrandLogo } from "@/components/brand-logo";
export function Logo() {
  return <BrandLogo className="logo-wordmark" />;
}
type AuthState = "signed-in" | "signed-out" | "unknown";

export function Header({ authState }: { authState: AuthState }) {
  const path = usePathname();
  const [accountOpen, setAccountOpen] = useState(false);
  const signedIn = authState === "signed-in";
  if (
    path.startsWith("/book/") ||
    ["/login", "/signup", "/forgot-password", "/update-password"].some(
      (route) => path.startsWith(route),
    )
  )
    return null;
  const accountActive =
    path === "/account" ||
    path.startsWith("/dashboard") ||
    path.startsWith("/settings");
  return (
    <>
      <header className="site-header">
        <Link className="header-brand" href="/" aria-label="REPPD home">
          <Logo />
        </Link>
        <form className="header-search" action="/" role="search">
          <button type="submit">SEARCH</button>
          <input name="q" type="search" aria-label="Search athletes" />
        </form>
        <nav aria-label="Main navigation" className="desktop-nav">
          <Link
            aria-current={
              path === "/" || path.startsWith("/athletes") ? "page" : undefined
            }
            href="/"
          >
            Home
          </Link>
          <Link
            aria-current={
              path.startsWith("/bookings") ||
              (path.startsWith("/dashboard") && !accountActive)
                ? "page"
                : undefined
            }
            href="/bookings"
          >
            Bookings
          </Link>
          <Link
            aria-current={path.startsWith("/calls") ? "page" : undefined}
            href="/calls"
          >
            Calls
          </Link>
          <Link
            aria-current={accountActive ? "page" : undefined}
            href="/account"
          >
            Account
          </Link>
        </nav>
        <div className="account-menu">
          <button
            className="profile-toggle"
            aria-label={
              accountOpen ? "Close account menu" : "Open account menu"
            }
            aria-expanded={accountOpen}
            aria-controls="account-menu-panel"
            onClick={() => setAccountOpen(!accountOpen)}
          >
            <Image
              src="/images/account-runner-kenya.png"
              alt=""
              width={40}
              height={40}
              sizes="40px"
            />
          </button>
          {accountOpen && (
            <nav
              className="account-menu-panel"
              id="account-menu-panel"
              aria-label="Account"
            >
              {signedIn ? (
                <>
                  <Link href="/account" onClick={() => setAccountOpen(false)}>
                    My account
                  </Link>
                  <Link href="/settings" onClick={() => setAccountOpen(false)}>
                    Settings
                  </Link>
                  <form action={signOut}>
                    <button type="submit">Log out</button>
                  </form>
                </>
              ) : (
                <Link href="/login" onClick={() => setAccountOpen(false)}>
                  Log in
                </Link>
              )}
            </nav>
          )}
        </div>
      </header>
    </>
  );
}
export function Footer() {
  const path = usePathname();
  if (
    path.startsWith("/book/") ||
    ["/login", "/signup", "/forgot-password", "/update-password"].some(
      (route) => path.startsWith(route),
    )
  )
    return null;
  return (
    <footer className="site-footer">
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} REPPD</span>
        <span>
          <Link href="/privacy">Privacy</Link> ·{" "}
          <Link href="/terms">Terms</Link> · <Link href="/safety">Safety</Link>{" "}
          · Secure Stripe payments
        </span>
      </div>
    </footer>
  );
}
