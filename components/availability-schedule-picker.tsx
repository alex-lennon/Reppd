"use client";

import { useState } from "react";
import styles from "./availability-schedule-picker.module.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const startHours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);
const endHours = [...startHours.slice(1), "23:59"];
const fallback = { start: "09:00", end: "17:00" };

type DaySchedule = { day: number; start: string; end: string };

export function AvailabilitySchedulePicker({ defaultValues = [{ day: 0, ...fallback }], multiple = true }: { defaultValues?: DaySchedule[]; multiple?: boolean }) {
  const [schedules, setSchedules] = useState<DaySchedule[]>(defaultValues);
  const selectedDays = new Set(schedules.map(({ day }) => day));

  function toggleDay(day: number) {
    setSchedules((current) => {
      const existing = current.find((schedule) => schedule.day === day);
      if (existing) return multiple ? current.filter((schedule) => schedule.day !== day) : current;
      const next = multiple ? current : [];
      return [...next, { day, ...fallback }].sort((a, b) => a.day - b.day);
    });
  }

  function updateTime(day: number, key: "start" | "end", value: string) {
    setSchedules((current) => current.map((schedule) => {
      if (schedule.day !== day) return schedule;
      if (key === "end") return { ...schedule, end: value };
      const end = schedule.end > value ? schedule.end : endHours.find((hour) => hour > value) ?? "23:59";
      return { ...schedule, start: value, end };
    }));
  }

  return (
    <>
      <div className={styles.days} role="group" aria-label={multiple ? "Choose one or more recurring days" : "Choose a recurring day"}>
        {days.map((day, index) => (
          <button
            className={styles.day}
            key={day}
            type="button"
            aria-pressed={selectedDays.has(index)}
            aria-label={day}
            onClick={() => toggleDay(index)}
          >
            <small>WEEKLY</small>
            <strong>{day.slice(0, 3).toUpperCase()}</strong>
          </button>
        ))}
      </div>
      {schedules.map((schedule) => {
        const starts = schedule.start && !startHours.includes(schedule.start) ? [schedule.start, ...startHours] : startHours;
        const laterEnds = endHours.filter((hour) => hour > schedule.start);
        const ends = schedule.end > schedule.start && !laterEnds.includes(schedule.end) ? [schedule.end, ...laterEnds] : laterEnds;
        return (
          <fieldset className={styles.schedule} key={schedule.day}>
            <legend>{days[schedule.day]}</legend>
            <input type="hidden" name="day" value={schedule.day} />
            <label>
              From
              <select name="start" value={schedule.start} onChange={(event) => updateTime(schedule.day, "start", event.target.value)} required>
                {starts.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
              </select>
            </label>
            <label>
              To
              <select name="end" value={schedule.end} onChange={(event) => updateTime(schedule.day, "end", event.target.value)} required>
                {ends.map((hour) => <option key={hour} value={hour}>{hour}{hour === "23:59" ? " · end of day" : ""}</option>)}
              </select>
            </label>
          </fieldset>
        );
      })}
      {!schedules.length && <p className={styles.hint}>Select at least one day to choose its hours.</p>}
    </>
  );
}
