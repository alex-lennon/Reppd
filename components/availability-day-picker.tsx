"use client";

import { useState } from "react";
import styles from "./availability-day-picker.module.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function AvailabilityDayPicker({ name = "day", defaultValue = 0 }: { name?: string; defaultValue?: number }) {
  const [selected, setSelected] = useState(defaultValue);

  return (
    <>
      <input type="hidden" name={name} value={selected} />
      <div className={styles.days} role="group" aria-label="Choose a recurring day">
        {days.map((day, index) => (
          <button
            className={styles.day}
            key={day}
            type="button"
            aria-pressed={selected === index}
            aria-label={day}
            onClick={() => setSelected(index)}
          >
            <small>WEEKLY</small>
            <strong>{day.slice(0, 3).toUpperCase()}</strong>
          </button>
        ))}
      </div>
    </>
  );
}
