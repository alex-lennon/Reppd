import Link from "next/link";
import { AccountForm } from "@/components/account-form";
import { respondToTrainingRequest } from "@/app/training-plans/request-actions";
import { money } from "@/lib/athletes";
import { ReloadTrainingRequests } from "./reload-training-requests";
import styles from "./training-plan-requests.module.css";

type Request = {
  id: string;
  runner_name: string;
  athlete_name: string;
  offer_name: string;
  duration_weeks: number | null;
  price_pence: number;
  runner_note: string;
  status: string;
  planLink?: { href: string; label: string };
  completed?: boolean;
};

const statusLabel: Record<string, string> = {
  pending: "Pending", accepted: "Accepted", declined: "Declined", cancelled: "Cancelled",
};

export function TrainingPlanRequests({ requests, view, incomplete = false }: {
  requests: Request[]; view: "runner" | "athlete"; incomplete?: boolean;
}) {
  if (!requests.length && !incomplete) return null;
  return <section id="training-requests" className={styles.panel} aria-label="Training requests">
    <h2>Training requests</h2>
    {incomplete && <div className={styles.loadError}>
      <p role="alert">{requests.length ? "Some training requests couldn’t be loaded." : "Training requests couldn’t be loaded."}</p>
      <ReloadTrainingRequests />
    </div>}
    {requests.length > 0 && <div className={styles.list}>
      {requests.map(request => <article className={styles.card} key={request.id}>
        <h3>{request.offer_name}</h3>
        <p>{view === "runner" ? request.athlete_name : request.runner_name} · {request.duration_weeks
          ? `${request.duration_weeks} weeks · ${money(request.price_pence)}`
          : `${money(request.price_pence)} / month`}</p>
        <p>{view === "runner" && request.status === "pending" ? "Awaiting coach response" : statusLabel[request.status] ?? "Unknown"}</p>
        {request.runner_note && <p className={styles.note}>{request.runner_note}</p>}
        {view === "athlete" && request.status === "accepted" && (
          request.completed ? <p>Plan completed</p> : <Link className="button dark" href={request.planLink?.href ?? `/dashboard/athlete/plans?request=${request.id}#plan-builder`}>{request.planLink?.label ?? "Create plan"}</Link>
        )}
        {request.status === "pending" && <div className={styles.actions}>
          {(view === "runner" ? [["cancelled", "Cancel request"]] : [["accepted", "Accept"], ["declined", "Decline"]])
            .map(([decision, label]) => <AccountForm key={decision} action={respondToTrainingRequest} submit={label}>
              <input name="id" type="hidden" value={request.id} />
              <input name="decision" type="hidden" value={decision} />
            </AccountForm>)}
        </div>}
      </article>)}
    </div>}
  </section>;
}
