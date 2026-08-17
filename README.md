# LinkPlease Backend

Automates Instagram DMs for creators: a user defines a keyword → DM rule, incoming
comment events get matched against it, and the right commenter gets DMed exactly
once — even though the upstream API redelivers events, delivers them out of order,
rate-limits, and occasionally reports success on a DM that never arrives.

Built against the mock Instagram API at `https://pseudogram-api.onrender.com`.

## Stack

Node.js, Express, MongoDB (Mongoose), axios. No frontend — this is an API-only service.

## Setup

```
npm install
cp .env.example .env   # fill in real values
npm start
```

Required environment variables (see `.env.example`):

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB Atlas connection string |
| `PSEUDOGRAM_API_KEY` | Your mock-API key — also used as the HMAC secret for verifying inbound webhook signatures |
| `PSEUDOGRAM_BASE_URL` | Base URL of the mock API |
| `PORT` | Local port (Render/most hosts override this automatically) |

## API

### `POST /rules`
```json
// Request
{ "keyword": "PRICE", "dm_message": "Here's the price list: ..." }
// Response 201
{ "rule_id": "...", "keyword": "PRICE", "dm_message": "..." }
```
Keyword matching is case-insensitive and matches anywhere in the comment text.

### `POST /webhook`
Receives comment events. Verifies the `X-PseudoGram-Signature` HMAC-SHA256 header
against the raw request body before doing anything else (`401` on mismatch). Persists
the event (deduped by `event_id` via a unique Mongo index) and responds `200`
immediately — rule matching and DM sending happen afterward, off the request path,
so a slow downstream call never risks the 5-second response budget.

### `GET /stats`
```json
{ "sent": 0, "failed": 0, "queued": 0, "duplicates_blocked": 0 }
```
All four numbers are computed live from the database on every request (`Dm` document
counts by status, plus a count of `DuplicateBlock` rows) — nothing is tracked in an
in-memory counter that could drift or reset on restart.

## How it works

**Event dedup** — `models/Event.js` has a unique index on `event_id`. Redelivered
events hit a duplicate-key error on insert and are acknowledged without reprocessing.

**Per-user-per-rule dedup** — the real guarantee behind "never DM the same user twice
for the same rule" is `models/RuleMatch.js`'s unique index on `(ruleId, userId)`.
Event-id dedup alone wouldn't catch a user triggering the same rule from two different
comments; this does, atomically, even under concurrent processing.

**`comment.deleted` handling** — `workers/eventProcessor.js` checks `DeletedComment`
before claiming a rule match, so a comment deleted before we process it (including
out-of-order, deleted-before-created) doesn't consume the user's one shot at that
rule. A DM already handed to the provider can't be recalled, but one still sitting in
`pending` gets cancelled.

**Sending, retries, and rate limiting** — `Dm` documents are a durable state machine
(`pending → queued → delivered/failed/cancelled`), driven by a single recurring
worker (`workers/dmWorker.js`) that scans for due rows rather than relying on
in-memory timers — a process restart just means the next tick picks up where things
left off. `services/rateLimiter.js` caps outbound sends at 10 per rolling 60 seconds.
Retries respect `Retry-After` on `429`, back off on `500`, never retry `400`, and use
an idempotency key per attempt. A DM the provider accepts but later reports as failed
gets retried as a fresh send rather than given up on immediately.

## Known limitations

See [`FAILURES.md`](FAILURES.md) for the specific, observed ways this system can
still lose a DM, send a duplicate, or misreport a number — including exact counts
from a 500-event/10-second load test.
