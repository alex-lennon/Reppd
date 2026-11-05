"use client";

import { useState } from "react";
import styles from "./availability-slot-picker.module.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

type DaySelection = { day: number; hours: string[] };
type ExistingWindow = { id: string; day_of_week: number; start_time: string; end_time: string };

function slotEnd(start: string) {
  const hour = Number(start.slice(0, 2));
  return hour === 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`;
}

export function AvailabilitySlotPicker({ defaultValues = [], existingWindows = [], excludeWindowId, multipleDays = true }: { defaultValues?: DaySelection[]; existingWindows?: ExistingWindow[]; excludeWindowId?: string; multipleDays?: boolean }) {
  const [selections, setSelections] = useState<DaySelection[]>(defaultValues);
  const selectedDays = new Set(selections.map(({ day }) => day));

  function toggleDay(day: number) {
    setSelections((current) => {
      if (current.some((selection) => selection.day === day))
        return multipleDays ? current.filter((selection) => selection.day !== day) : current;
      const next = multipleDays ? current : [];
      return [...next, { day, hours: [] }].sort((a, b) => a.day - b.day);
    });
  }

  function toggleHour(day: number, hour: string) {
    setSelections((current) => current.map((selection) => selection.day !== day ? selection : {
      ...selection,
      hours: selection.hours.includes(hour)
        ? selection.hours.filter((selected) => selected !== hour)
        : [...selection.hours, hour].sort(),
    }));
  }

  return (
    <>
      <div className={styles.days} role="group" aria-label={multipleDays ? "Choose one or more recurring days" : "Choose a recurring day"}>
        {days.map((day, index) => (
          <button
            className={styles.day}
            key={day}
            type="button"
            aria-pressed={selectedDays.has(index)}
            aria-label={day}
            disabled={!multipleDays && defaultValues[0] !== undefined && index !== defaultValues[0].day}
            onClick={() => toggleDay(index)}
          >
            <small>WEEKLY</small>
            <strong>{day.slice(0, 3).toUpperCase()}</strong>
          </button>
        ))}
      </div>
      {selections.map((selection) => {
        const conflicts = new Set(existingWindows.filter((window) => window.id !== excludeWindowId && window.day_of_week === selection.day).map((window) => window.start_time.slice(0, 5) + "–" + window.end_time.slice(0, 5)));
        const selected = new Set(selection.hours);
        return (
          <fieldset className={styles.slotCard} key={selection.day}>
            <legend>{days[selection.day]} · choose hour slots</legend>
            <div className={styles.slotGrid} role="group" aria-label={`${days[selection.day]} hour slots`}>
              {hours.map((hour) => {
                const end = slotEnd(hour);
                const unavailable = existingWindows.some((window) => window.id !== excludeWindowId && window.day_of_week === selection.day && hour < window.end_time.slice(0, 5) && end > window.start_time.slice(0, 5));
                const isSelected = selected.has(hour);
                return (
                  <button
                    className={styles.slot}
                    key={hour}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${hour} to ${hour === "23:00" ? "midnight" : end}`}
                    disabled={unavailable}
                    onClick={() => toggleHour(selection.day, hour)}
                  >
                    <small>{hour === "23:00" ? "11 PM" : hour}</small>
                    <strong>{hour === "23:00" ? "MIDNIGHT" : end}</strong>
                  </button>
                );
              })}
            </div>
            {selection.hours.map((hour) => <span className={styles.hiddenPair} key={hour}>
              <input type="hidden" name="day" value={selection.day} />
              <input type="hidden" name="hour" value={hour} />
            </span>)}
            <p className={styles.help}>{selection.hours.length ? `${selection.hours.length} ${selection.hours.length === 1 ? "hour" : "hours"} selected` : "Tap each hour you want runners to be able to book."}</p>
            {conflicts.size > 0 && <p className={styles.help}>Greyed out hours are already covered by another availability window.</p>}
          </fieldset>
        );
      })}
      {!selections.length && <p className={styles.help}>Select one or more days to choose bookable hours.</p>}
    </>
  );
}
