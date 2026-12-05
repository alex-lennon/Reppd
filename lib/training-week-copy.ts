type Session = { week_number: number; title: string };

export function copyTrainingWeek<T extends Session>(sessions: T[], from: number, to: number, duration: number) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || !Number.isInteger(duration)
    || from < 1 || to < 1 || from > duration || to > duration || from === to || duration > 52
    || sessions.some(s => s.week_number === to)) return null;
  const source = sessions.filter(s => s.week_number === from && s.title.trim());
  if (!source.length) return null;
  return { sessions: [...sessions, ...source.map(s => ({ ...s, week_number: to }))], count: source.length };
}
