"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
export function Logo() {
  return <BrandLogo className="logo-wordmark" />;
}
export function Header() {
  const path = usePathname();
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
            aria-current={path.startsWith("/training-plans") || path.startsWith("/dashboard/athlete/plans") ? "page" : undefined}
            href="/training-plans"
          >
            Training plans
          </Link>
          <Link
            aria-current={accountActive ? "page" : undefined}
            href="/account"
          >
            Account
          </Link>
        </nav>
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
          · <Link href="/support">Help</Link> · Secure Stripe payments
        </span>
      </div>
    </footer>
  );
}
