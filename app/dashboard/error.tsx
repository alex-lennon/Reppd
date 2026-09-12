"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page-wrap">
      <h1>Couldn’t load your account.</h1>
      <p>Please try again.</p>
      <button className="button dark" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
