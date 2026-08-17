# Known failure modes

## 1. `comment.deleted` arriving mid-claim can still let a DM through, or wrongly consume a user's one shot at a rule

`handleCreated` in `workers/eventProcessor.js` checks `DeletedComment` for the comment before attempting to claim `(ruleId, userId)`, specifically so a comment deleted before we ever process it doesn't burn the user's only shot at that rule. But the check and the claim are two separate operations, not one atomic step. If `comment.deleted` arrives in the gap between them, the claim still goes through as if the comment were never deleted.

This isn't theoretical — I ran a 500-event/10-second load test (self-generated, since I couldn't get a public URL working this session — see below) with 38 comments deliberately deleted ~250ms before their own `comment.created` arrived, to simulate out-of-order delivery. 6 of the 38 raced through anyway: 1 was fully claimed and a DM was queued for it despite the deletion, and 5 were processed as "already claimed" duplicate blocks (i.e. treated as if a real comment had been seen, when it should have been silently skipped). At 500-events-in-10-seconds concurrency, roughly 16% of intentionally-out-of-order delete/create pairs hit this window.

## 2. A crash between claiming a rule match and creating the DM record loses that DM permanently, with no trace in `/stats`

`tryClaimAndQueue` does two separate writes: insert the `RuleMatch` claim (unique on `ruleId`+`userId`), then create the `Dm` document. If the process crashes in the gap between them, the `RuleMatch` row persists — permanently blocking that user from ever being claimed for that rule again — but no `Dm` document exists to retry, poll, or report on. The DM is silently gone: not `sent`, not `failed`, not `queued`, not `duplicates_blocked`. It just never happened and there's no way to detect it after the fact. I haven't observed this directly (it requires a crash inside a specific few-millisecond window), but it's a structural gap since MongoDB isn't giving us a multi-document transaction here, and nothing else would catch it.

## 3. The client-side rate limiter is a strong mitigation, not an absolute guarantee against 429s

`services/rateLimiter.js` caps outbound `POST /v1/dm/send` calls at 10 per rolling 60-second window before we ever make the call. In the same 500-event load test, 2 of roughly 110+ send attempts still came back `429` from the provider despite our own limiter reporting capacity available — almost certainly a small timing misalignment between our rolling-window bookkeeping and the provider's own enforcement right at the boundary. Both recovered cleanly via the `Retry-After`-driven backoff with no DM lost, but "the rate limit is never breached" isn't literally true under sustained load — it's "breached rarely, at the edges, and always recovered."

## 4. Free-tier hosting cold starts risk the 5-second webhook response budget

Render's free web service tier (the most likely deployment target given this is a personal project) sleeps after 15 minutes of inactivity and takes 30-60 seconds to wake on the next request. If Pseudogram's webhook hits us during that wake-up window, we could miss the "respond within 5 seconds" requirement on the first event after any idle period, or the delivery could just appear to fail/timeout entirely from their side. This isn't an application bug, but it's a real gap in the deployed system as it will likely be submitted, since I ran out of session time getting a paid/always-on instance sorted out.
