export function londonToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function ageOnDate(birthDate: string, today = londonToday()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day || birthDate > today) return null;
  const [todayYear, todayMonth, todayDay] = today.split('-').map(Number);
  return todayYear - year - (todayMonth < month || (todayMonth === month && todayDay < day) ? 1 : 0);
}

export function isValidBirthDate(birthDate: string, today = londonToday()) {
  const age = ageOnDate(birthDate, today);
  return age !== null && age >= 13 && age <= 120;
}

export function isUnder16(birthDate: string, today = londonToday()) {
  const age = ageOnDate(birthDate, today);
  return age !== null && age < 16;
}
