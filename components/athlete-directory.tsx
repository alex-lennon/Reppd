"use client";
import { useState } from "react";
import { type Athlete } from "@/lib/athletes";
import { AthleteCard } from "./athlete-card";

const surfaces = ["All", "Track", "Road", "Cross-country"] as const;
type Surface = (typeof surfaces)[number];

function matchesSurface(events: string[], surface: Surface) {
  if (surface === "All") return true;
  const normalized = events
    .join(" ")
    .toLowerCase()
    .replace(/-/g, " ");
  if (surface === "Track") return /\b(800m|1500m|3000m|track)\b/.test(normalized);
  if (surface === "Road") return /\b(5k|10k|half marathon|marathon|road)\b/.test(normalized);
  return /cross country|\bxc\b/.test(normalized);
}

export function AthleteDirectory({
  athletes,
  initialQuery = "",
  initialEvent = "All",
}: {
  athletes: Athlete[];
  initialQuery?: string;
  initialEvent?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [event, setEvent] = useState<Surface>(
    surfaces.find((surface) => surface === initialEvent) || "All",
  );
  const [sort, setSort] = useState("featured");
  const result = athletes
    .filter(
      (a) =>
        matchesSurface(a.events, event) &&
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
        <div className="event-filters" aria-label="Filter by running surface">
          {surfaces.map((e) => (
            <button
              key={e.replace("-", " ").toUpperCase()}
              aria-pressed={e === event}
              onClick={() => setEvent(e)}
            >
              {e.replace("-", " ").toUpperCase()}
            </button>
          ))}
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
          {result.length} {result.length === 1 ? "athlete" : "athletes"}{" "}
          {event === "All" ? "to learn from" : `in ${event}`}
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
              ? "Try another name, location or event."
              : "Our first athlete profiles are being prepared. Accepted athletes will appear here."}
          </p>
          <button
            className="button dark"
            onClick={() => {
              setQuery("");
              setEvent("All");
            }}
          >
            Clear filters <span>↗</span>
          </button>
        </div>
      )}
    </>
  );
}
