import { hasSupabaseConfig, publicSupabase } from '@/lib/supabase';
import type { Athlete, SessionType, Slot } from '@/lib/types';

const siteUrl = process.env.EXPO_PUBLIC_REPPD_SITE_URL || 'https://www.reppd.xyz';

export function athletePhotoUrl(id: string) {
  return `${siteUrl.replace(/\/$/, '')}/athlete-photo/${encodeURIComponent(id)}`;
}

export async function listAthletes(): Promise<Athlete[]> {
  if (!hasSupabaseConfig) throw new Error('Add the Supabase URL and publishable key in mobile/.env.local.');
  const { data: profiles, error } = await publicSupabase.from('athlete_profiles')
    .select('athlete_id,slug,display_name,location,headline,bio,events,achievements,photo_path')
    .eq('status', 'approved').order('display_name');
  if (error) throw new Error('Athletes could not be loaded. Check your connection and try again.');
  if (!profiles?.length) return [];
  const ids = profiles.map((profile) => profile.athlete_id);
  const { data: sessions, error: sessionsError } = await publicSupabase.from('session_types')
    .select('id,athlete_id,title,description,minutes,price_pence').in('athlete_id', ids).order('minutes');
  if (sessionsError) throw new Error('Session options could not be loaded. Try again shortly.');
  return profiles.map((profile) => ({
    id: profile.athlete_id,
    slug: profile.slug,
    name: profile.display_name,
    location: profile.location,
    headline: profile.headline,
    bio: profile.bio,
    events: profile.events || [],
    achievements: profile.achievements || [],
    image: profile.photo_path ? athletePhotoUrl(profile.athlete_id) : null,
    sessions: (sessions || []).filter((session) => session.athlete_id === profile.athlete_id) as SessionType[],
  } satisfies Athlete));
}

export async function getAthlete(id: string): Promise<Athlete | null> {
  const athletes = await listAthletes();
  return athletes.find((athlete) => athlete.id === id) || null;
}

export async function getSession(id: string): Promise<{ athlete: Athlete; session: SessionType } | null> {
  if (!hasSupabaseConfig) throw new Error('Add the Supabase URL and publishable key in mobile/.env.local.');
  const { data, error } = await publicSupabase.from('session_types')
    .select('id,athlete_id,title,description,minutes,price_pence').eq('id', id).maybeSingle();
  if (error) throw new Error('This session could not be loaded. Check your connection and try again.');
  if (!data) return null;
  const { data: profile, error: profileError } = await publicSupabase.from('athlete_profiles')
    .select('athlete_id,slug,display_name,location,headline,bio,events,achievements,photo_path')
    .eq('athlete_id', data.athlete_id).eq('status', 'approved').maybeSingle();
  if (profileError) throw new Error('This athlete could not be loaded. Check your connection and try again.');
  if (!profile) return null;
  const session = { id: data.id, athlete_id: data.athlete_id, title: data.title, description: data.description, minutes: data.minutes, price_pence: data.price_pence };
  return {
    athlete: { id: profile.athlete_id, slug: profile.slug, name: profile.display_name, location: profile.location, headline: profile.headline, bio: profile.bio, events: profile.events || [], achievements: profile.achievements || [], image: profile.photo_path ? athletePhotoUrl(profile.athlete_id) : null, sessions: [session] },
    session,
  };
}

export async function listAvailableSlots(sessionId: string, from: string): Promise<Slot[]> {
  if (!hasSupabaseConfig) throw new Error('Add the Supabase URL and publishable key in mobile/.env.local.');
  const { data, error } = await publicSupabase.rpc('available_slots', { p_session: sessionId, p_from: from, p_days: 7 });
  if (error) throw new Error('Availability could not be loaded. Try another week.');
  return (data || []) as Slot[];
}

export function localDateKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function londonDateLabel(date: Date, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'Europe/London' }).format(date);
}

export function deviceTimeLabel(iso: string) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function deviceDateTimeLabel(iso: string) {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso));
}

export function money(pence: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: pence % 100 ? 2 : 0 }).format(pence / 100);
}
