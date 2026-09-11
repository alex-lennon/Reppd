import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty-state">
      <div className="eyebrow">404 / OFF THE COURSE</div>
      <h1>This page took a wrong turn.</h1>
      <p>Let’s get you back to the runners.</p>
      <Link className="button dark" href="/athletes">
        Find an athlete ↗
      </Link>
    </div>
  );
}
