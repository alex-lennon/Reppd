import { publicSupabase, supabase } from '@/lib/supabase';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export type TrainingOffer = { key: string; name: string; weeks: number | null; pence: number };

export async function getPublishedTrainingOffers(athleteId: string): Promise<TrainingOffer[]> {
  if (!uuid.test(athleteId)) return [];
  const [fixed, monthly] = await Promise.all([
    publicSupabase.from('training_plan_products').select('id,name,duration_weeks,price_pence')
      .eq('athlete_id', athleteId).order('sort_order'),
    publicSupabase.from('training_plan_offers').select('monthly_price_pence').eq('athlete_id', athleteId).maybeSingle(),
  ]);
  if (fixed.error || monthly.error) throw new Error('Training offers are unavailable right now.');
  const result: TrainingOffer[] = (fixed.data ?? []).map(p => ({
    key: p.id, name: p.name, weeks: p.duration_weeks, pence: p.price_pence,
  }));
  if (monthly.data?.monthly_price_pence) result.push({
    key: 'monthly', name: 'Monthly coaching', weeks: null, pence: monthly.data.monthly_price_pence,
  });
  return result;
}

export function trainingOfferPath(slug: string, key: string) {
  if (!/^[a-z0-9][a-z0-9-]{0,159}$/i.test(slug) || (key !== 'monthly' && !uuid.test(key)))
    throw new Error('This training offer is unavailable.');
  return `/${slug}/training?offer=${encodeURIComponent(key)}`;
}

export async function hasPendingTrainingRequest(userId: string, athleteId: string, key: string) {
  const { data, error } = await supabase.from('training_plan_requests').select('id')
    .eq('runner_id', userId).eq('athlete_id', athleteId).eq('offer_key', key).eq('status', 'pending').maybeSingle();
  if (error) throw new Error('Your training request status is unavailable.');
  return Boolean(data);
}
