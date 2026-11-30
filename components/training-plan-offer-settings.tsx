"use client";

import { useActionState, useMemo, useState } from "react";
import type { FormResult } from "@/app/auth/actions";
import { saveTrainingOffer } from "@/app/dashboard/athlete/plans/actions";
import styles from "./training-plan-offer-settings.module.css";

type PlanOption = { name: string; durationWeeks: number; pricePounds: string };
type PlanOptionWithKey = PlanOption & { key: string };

export function TrainingPlanOfferSettings({
  initialOptions,
  initialMonthlyPricePounds,
}: {
  initialOptions: PlanOption[];
  initialMonthlyPricePounds: string;
}) {
  const [options, setOptions] = useState<PlanOptionWithKey[]>(() =>
    initialOptions.map((option, index) => ({ ...option, key: String(index) })),
  );
  const [monthlyPrice, setMonthlyPrice] = useState(initialMonthlyPricePounds);
  const [state, formAction, pending] = useActionState(
    saveTrainingOffer,
    {} as FormResult,
  );
  const payload = useMemo(
    () => JSON.stringify(options.map(({ name, durationWeeks, pricePounds }) => ({
      name,
      duration_weeks: durationWeeks,
      price_pounds: pricePounds,
    }))),
    [options],
  );

  function updateOption(index: number, key: keyof PlanOption, value: string | number) {
    setOptions(current => current.map((option, i) =>
      i === index ? { ...option, [key]: value } : option,
    ));
  }

  return <form action={formAction} className={styles.form}>
    <fieldset disabled={pending}>
      <div className={styles.layout}>
        <section className={`app-panel ${styles.plansPanel}`}>
          <h2>Training plans</h2>
          <div className={styles.options}>
            {options.map((option, index) => (
              <div className={styles.option} key={option.key}>
                <h3>{option.name || "Training plan"}</h3>
                <label>
                  Plan name
                  <input
                    name={`plan_name_${index}`}
                    value={option.name}
                    onChange={event => updateOption(index, "name", event.target.value)}
                    maxLength={80}
                    required
                  />
                </label>
                <label>
                  Plan length (weeks)
                  <input
                    type="number"
                    min="1"
                    max="52"
                    step="1"
                    value={option.durationWeeks}
                    onChange={event => updateOption(index, "durationWeeks", Number(event.target.value))}
                    required
                  />
                </label>
                <label>
                  Price (£)
                  <input
                    type="number"
                    min="0.01"
                    max="9999.99"
                    step="0.01"
                    value={option.pricePounds}
                    onChange={event => updateOption(index, "pricePounds", event.target.value)}
                    required
                  />
                </label>
                {options.length > 1 && (
                  <button
                    type="button"
                    className={styles.removeButton}
                    onClick={() => setOptions(current => current.filter((_, i) => i !== index))}
                    aria-label={`Remove ${option.name || "training plan"}`}
                  >
                    Remove plan
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className={styles.actionButton}
            onClick={() => setOptions(current => [
              ...current,
              { key: crypto.randomUUID(), name: "", durationWeeks: 10, pricePounds: "" },
            ])}
          >
            + Add training plan
          </button>
        </section>
        <section className={`app-panel ${styles.subscription}`}>
          <h2>Coaching subscription</h2>
          <label>
            Monthly price (£)
            <input
              type="number"
              name="monthly_price_pounds"
              min="0.01"
              max="9999.99"
              step="0.01"
              value={monthlyPrice}
              onChange={event => setMonthlyPrice(event.target.value)}
              placeholder="Optional"
            />
          </label>
        </section>
        <input type="hidden" name="plan_options" value={payload}/>
        <button className={styles.actionButton} type="submit">
          {pending ? "Saving…" : "Save settings"}
        </button>
      </div>
    </fieldset>
    {state.error && <p role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
  </form>;
}