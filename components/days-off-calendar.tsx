"use client";

import { useState } from "react";
import styles from "./days-off-calendar.module.css";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function DaysOffCalendar({ blocked = [] }: { blocked?: string[] }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState<string[]>([]);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const calendarStart = new Date(month.getFullYear(), month.getMonth(), 1 - offset);
  const today = dateKey(new Date());
  const blockedDays = new Set(blocked.map((value) => value.slice(0, 10)));
  const dates = Array.from({ length: 42 }, (_, index) => new Date(calendarStart.getFullYear(), calendarStart.getMonth(), calendarStart.getDate() + index));

  return (
    <div className={styles.calendar}>
      <div className={styles.header}>
        <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
        <strong>{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(month)}</strong>
        <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
      </div>
      <div className={styles.grid} role="group" aria-label={`Dates in ${new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(month)}`}>
        {weekdays.map((day) => <span className={styles.weekday} key={day}>{day}</span>)}
        {dates.map((date) => {
          const key = dateKey(date);
          const inMonth = date.getMonth() === month.getMonth();
          const disabled = !inMonth || key < today || blockedDays.has(key);
          const isSelected = selected.includes(key);
          return (
            <button
              className={`${styles.date}${!inMonth ? ` ${styles.outside}` : ""}${isSelected ? ` ${styles.selected}` : ""}${blockedDays.has(key) ? ` ${styles.blocked}` : ""}`}
              key={key}
              type="button"
              aria-label={new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date)}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => setSelected((current) => isSelected ? current.filter((item) => item !== key) : [...current, key].sort())}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
      {selected.map((day) => <input key={day} type="hidden" name="day" value={day} />)}
      <p className={styles.help}>{selected.length ? `${selected.length} ${selected.length === 1 ? "date" : "dates"} selected` : "Choose one or more dates to block."}</p>
    </div>
  );
}
