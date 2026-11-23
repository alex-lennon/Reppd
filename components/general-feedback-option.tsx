import { AccountForm } from "@/components/account-form";
import { sendGeneralFeedback } from "@/app/feedback/actions";

export function GeneralFeedbackOption() {
  return (
    <details className="account-feedback-option">
      <summary>Send feedback to REPPD</summary>
      <p>Share a general suggestion, idea or issue. This message is only visible to the REPPD team.</p>
      <AccountForm action={sendGeneralFeedback} submit="Send feedback">
        <label>
          Your feedback
          <textarea
            name="message"
            required
            minLength={5}
            maxLength={2000}
            rows={4}
            placeholder="What could we improve?"
          />
        </label>
      </AccountForm>
    </details>
  );
}
