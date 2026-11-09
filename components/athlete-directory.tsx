"use client";
import { useState } from "react";
import { type Athlete } from "@/lib/athletes";
import { AthleteCard } from "./athlete-card";

export function AthleteDirectory({
  athletes,
  initialQuery = "",
}: {
  athletes: Athlete[];
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState("featured");
  const result = athletes
    .filter(
      (a) =>
        `${a.name} ${a.location} ${a.specialties.join(" ")}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "price"
        ? Math.min(...a.consultations.map((s) => s.pricePence)) -
          Math.min(...b.consultations.map((s) => s.pricePence))
        : sort === "name"
          ? a.name.localeCompare(b.name)
          : 0,
    );
  return (
    <>
      <div className="directory-tools">
        <div className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            aria-label="Search athletes"
            placeholder="SEARCH ATHLETES"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="sort-label">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="featured">Featured</option>
            <option value="price">Price: low to high</option>
            <option value="name">Name: A–Z</option>
          </select>
        </label>
      </div>
      <div className="results-heading">
        <p role="status">
          {result.length} {result.length === 1 ? "athlete" : "athletes"} to learn from
        </p>
      </div>
      {result.length ? (
        <div className="athlete-grid">
          {result.map((a) => (
            <AthleteCard key={a.id} athlete={a} index={athletes.indexOf(a)} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>
            {athletes.length
              ? "No runners in this lane."
              : "The start list is taking shape."}
          </h2>
          <p>
            {athletes.length
              ? "Try another name or location."
              : "Our first athlete profiles are being prepared. Accepted athletes will appear here."}
          </p>
          <button
            className="button dark"
            onClick={() => {
              setQuery("");
            }}
          >
            Clear search <span>↗</span>
          </button>
        </div>
      )}
    </>
  );
}
