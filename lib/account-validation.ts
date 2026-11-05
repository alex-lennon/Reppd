export function field(form: FormData, name: string, max = 200) {
  const value = form.get(name);
  if (typeof value !== "string" || value.trim().length > max)
    throw new Error(`Check ${name.replaceAll("_", " ")}.`);
  return value.trim();
}
export function sessionInput(form: FormData) {
  const title = field(form, "title", 80);
  const description = field(form, "description", 500);
  const duration = Number(field(form, "minutes"));
  const price = field(form, "price");
  if (
    !title ||
    ![15, 30, 60].includes(duration) ||
    !/^\d{1,4}(\.\d{1,2})?$/.test(price) ||
    Number(price) <= 0
  )
    throw new Error(
      "Enter a title, a session length and a price between £0.01 and £9,999.99.",
    );
  return {
    title,
    description,
    minutes: duration,
    price_pence: Math.round(Number(price) * 100),
  };
}
export function availabilityInput(form: FormData) {
  const day = Number(field(form, "day"));
  const start = field(form, "start");
  const end = field(form, "end");
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (
    !Number.isInteger(day) ||
    day < 0 ||
    day > 6 ||
    !time.test(start) ||
    !time.test(end) ||
    start >= end
  )
    throw new Error("Choose a day and an end time after the start time.");
  return { day_of_week: day, start_time: start, end_time: end };
}

export function availabilitySlotsInput(form: FormData) {
  const days = form.getAll("day");
  const hours = form.getAll("hour");
  if (!days.length || days.length !== hours.length)
    throw new Error("Select at least one day and one-hour slot.");
  const seen = new Set<string>();
  return days.map((rawDay, index) => {
    const rawHour = hours[index];
    if (typeof rawDay !== "string" || typeof rawHour !== "string")
      throw new Error("Choose valid days and hours.");
    const day = Number(rawDay);
    const start = rawHour.trim();
    const time = /^(?:[01]\d|2[0-3]):00$/;
    const key = `${day}:${start}`;
    if (!Number.isInteger(day) || day < 0 || day > 6 || !time.test(start) || seen.has(key))
      throw new Error("Choose each hourly slot once.");
    seen.add(key);
    const hour = Number(start.slice(0, 2));
    const end = hour === 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`;
    return { day_of_week: day, start_time: start, end_time: end };
  });
}
