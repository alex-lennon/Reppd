"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page-wrap empty-state">
      <h1>Let’s try that again.</h1>
      <p>We couldn’t load this page. Please try again in a moment.</p>
      <button className="button dark" onClick={reset}>
        Try again
      </button>
      <p>
        <a href="/">Back to REPPD</a>
      </p>
    </div>
  );
}
