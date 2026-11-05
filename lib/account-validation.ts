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

export function availabilityWindowsInput(form: FormData) {
  const days = form.getAll("day");
  const starts = form.getAll("start");
  const ends = form.getAll("end");
  if (!days.length || days.length !== starts.length || days.length !== ends.length)
    throw new Error("Choose at least one day and its hours.");
  const seen = new Set<number>();
  return days.map((rawDay, index) => {
    if (typeof rawDay !== "string" || typeof starts[index] !== "string" || typeof ends[index] !== "string")
      throw new Error("Choose a valid day and hours.");
    const day = Number(rawDay);
    const start = starts[index].trim();
    const end = ends[index].trim();
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!Number.isInteger(day) || day < 0 || day > 6 || seen.has(day) || !time.test(start) || !time.test(end) || start >= end)
      throw new Error("Choose each day once and an end time after its start time.");
    seen.add(day);
    return { day_of_week: day, start_time: start, end_time: end };
  });
}
