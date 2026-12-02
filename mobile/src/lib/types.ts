export type SessionType = {
  id: string;
  athlete_id: string;
  title: string;
  description: string;
  minutes: number;
  price_pence: number;
};

export type Athlete = {
  id: string;
  slug: string;
  name: string;
  location: string;
  headline: string;
  bio: string;
  events: string[];
  achievements: string[];
  intro: string;
  bests: { event: string; time: string }[];
  specialties: string[];
  image: string | null;
  sessions: SessionType[];
};

export type Slot = { starts_at: string; ends_at: string };

export type Member = { id: string; full_name: string | null; role: 'runner' | 'athlete' };

export type Booking = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
  athlete_id: string;
  runner_id: string;
  session_types: Pick<SessionType, 'title' | 'minutes' | 'price_pence'> | null;
  athlete_profiles: { display_name: string } | null;
};
