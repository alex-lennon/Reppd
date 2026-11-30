import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { TrainingPlanOfferSettings } from "@/components/training-plan-offer-settings";
import styles from "../../../dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plan setup" };

export default async function TrainingPlanSetupPage() {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");
  const [{ data: offer }, { data: products, error }] = await Promise.all([
    client.from("training_plan_offers").select("default_duration_weeks,one_time_price_pence,monthly_price_pence").eq("athlete_id", user.id).maybeSingle(),
    client.from("training_plan_products").select("name,duration_weeks,price_pence,sort_order").eq("athlete_id", user.id).order("sort_order"),
  ]);
  const initialOptions = products?.length
    ? products.map(product => ({
        name: product.name,
        durationWeeks: product.duration_weeks,
        pricePounds: (product.price_pence / 100).toFixed(2),
      }))
    : [{
        name: "Training plan",
        durationWeeks: offer?.default_duration_weeks ?? 10,
        pricePounds: offer?.one_time_price_pence == null ? "" : (offer.one_time_price_pence / 100).toFixed(2),
      }];

  return <div className={styles.page}>
    <header><div><p>ATHLETE SETUP</p><h1>Training plan setup</h1></div><Link href="/dashboard/athlete/plans" className="button light">Back</Link></header>
    {error && <p role="alert">Training plan options could not be loaded.</p>}
    <TrainingPlanOfferSettings
      initialOptions={initialOptions}
      initialMonthlyPricePounds={offer?.monthly_price_pence == null ? "" : (offer.monthly_price_pence / 100).toFixed(2)}
    />
  </div>;
}