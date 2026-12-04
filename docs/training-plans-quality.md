# Training Plans quality pass

Kickoff production reference: `d9f1aed1befcdeedd036ffe78499c96b19cc8e27`. This branch is for fixes and evidence; verify the latest live reference before proposing a release. No training checkout, charges, or subscriptions are activated here. Training offers belong under the athlete profile. No live notifications, real booking/payment, or production data changes for tests.

## Baseline and first pass

The last release passed local role/browser checks for published offer pricing, no-payment copy, expandable sample week, auth return to the selected offer, submitting one request and showing it pending, and opening/saving a runner workout. It also verified final-check-in confirmation, the next unfinished approved week on reload, access to previous/blank approved weeks and exclusion of unapproved workouts. This is fixture evidence, not a full live coach-to-runner test.

Build an isolated two-role fixture now: runner opens fixed or monthly offer, logs in, requests and cancels; starting from a clean request the coach then accepts, creates a draft with runner and length filled in, adds AM/PM workouts or imports a template, safely saves/edits, approves week 1 with a fake mail delivery, then the same runner sees only approved sessions, checks in, and reads the coach's reply. Verify declined/cancelled/stale states; test narrow mobile and keyboard use. Use synthetic accounts and fake outbound delivery only. Negative tests: unauthorized role or different runner/coach, stale edit, no workouts, SMTP failure/unknown outcome, concurrent approval, and a send-recording failure. Check deep links and the empty state with a sole athlete.

## Source-review hypotheses to reproduce before editing

1. **Later-week approval double clicks/retries.** Draft week one claims a lock before sending, but an active plan currently checks for an earlier send, emails, then inserts the send marker without the same lock. Reproduce with a local controlled provider race; verify that known retries cannot deliver two emails. Any DB change needs staged tests and must preserve existing send history.
2. **Request-to-plan handoff.** The coach sees “Create plan” for every accepted request regardless of existing draft or plan. Check whether that causes duplicate plans or makes it hard to resume one. Don't infer linkage between different offers from one runner without a reliable key.
3. **Recoverability.** Reproduce a delivery failure and failure after the provider accepts; verify coach sees a specific next action and drafts remain private before approval. Keep current publication order/policy unless tested and explicitly approved for a change.

After each pass record test outputs / reproduction status and durable branch commits. Prioritize significant verified friction. Batch proven changes for Alex's approval before production publish. Consider the pass complete when the core flows and failure cases pass, the on-phone and keyboard checks pass, and there are no remaining high-impact findings after an independent recheck.
