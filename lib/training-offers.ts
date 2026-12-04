import "server-only";
import { publicClient } from "@/lib/athlete-data";

type TrainingOffer = {
  key: string;
  name: string;
  weeks: number | null;
  pricePence: number;
};

export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function getTrainingOffers(athleteId: string): Promise<TrainingOffer[]> {
  if (!uuidPattern.test(athleteId)) return [];
  const db = publicClient();
  if (!db) return [];
  const [plans, monthly] = await Promise.all([
    db.from("training_plan_products")
      .select("id,name,duration_weeks,price_pence").eq("athlete_id", athleteId).order("sort_order"),
    db.from("training_plan_offers").select("monthly_price_pence")
      .eq("athlete_id", athleteId).maybeSingle(),
  ]);
  const offers = (plans.data ?? []).map(plan => ({
    key: plan.id, name: plan.name, weeks: plan.duration_weeks, pricePence: plan.price_pence,
  })) as TrainingOffer[];
  if (monthly.data?.monthly_price_pence) {
    offers.push({ key: "monthly", name: "Monthly coaching", weeks: null, pricePence: monthly.data.monthly_price_pence });
  }
  return offers;
}
