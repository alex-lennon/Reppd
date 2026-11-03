"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="app-page app-error-page" style={{ minHeight: "70vh", alignContent: "center", background: "#000", color: "#fff" }}>
      <p className="app-eyebrow">REPPD</p>
      <h1>Something went wrong.</h1>
      <p>We couldn’t load this page just now.</p>
      <button className="app-button app-button-secondary" onClick={reset}>
        Try again
      </button>
      <a className="app-back" href="/">Back to REPPD</a>
    </div>
  );
}
