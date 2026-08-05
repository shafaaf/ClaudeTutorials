# Personal Dashboard

One-page daily brief: live clock, today/tomorrow calendar, needs-attention (email + calendar), daily todos, and four news sections — Major News, Tech AI & Research, Stocks & Markets, Everything Else.

**Status:** active. Rebuilt as a React frontend + Node backend (was a hand-written static HTML file).

## Architecture

```
web/  React SPA (Vite)  ──fetch──>  server/  Express JSON API
                                       ├── fetch/   Google Calendar, Gmail, RSS, quotes
                                       ├── llm.js   Claude API — writes prose only
                                       └── cache.js incremental-refresh decisions
```

Three layers, and the LLM is confined to the middle one:

1. **Fetch — deterministic, no LLM, free.** Calendar events, full Gmail threads, RSS articles, live stock/crypto quotes.
2. **Reason — one Claude API call per stale section.** Raw material in, structured JSON bullets out.
3. **Render — React, no LLM.** JSON becomes components.

Two invariants make the output trustworthy:

- **Source URLs are validated against the fetched set.** The model may only cite a URL that the RSS fetch actually returned. A fabricated or homepage link is rejected and the call retried; on repeated failure the section keeps its old bullets and is flagged stale. Invented links are structurally impossible, not just discouraged.
- **Numbers are never recalled.** Market figures come from the quote API and are handed to the model to echo. It writes the sentence; it does not supply the price.

### Worked example: how a news bullet is made

**1. Fetch** returns real data:
```json
{ "symbol": "NVDA", "price": 200.75, "changePct": -2.93 }
{ "title": "Chip selloff deepens as SK Hynix, Samsung slide",
  "link": "https://www.cnbc.com/2026/07/29/chip-selloff-...html",
  "outlet": "CNBC" }
```

**2. Claude** gets that plus this file's rules, and returns:
```json
{ "text": "Chip stocks just had a brutal week.",
  "detail": "Nvidia, SK Hynix, Samsung, Micron, AMD and TSMC together shed more than $1 trillion.",
  "example": "Nvidia alone closed down 2.93% at $200.75.",
  "sourceName": "CNBC",
  "sourceUrl": "https://www.cnbc.com/2026/07/29/chip-selloff-...html" }
```

**3. Render** — React draws it. The price came from the quote API, not the model's memory. The URL had to come from the fetched set.

### Anthropic API — one call site, on purpose

Every model call goes through **`callTool()` in `server/llm.js`** — the only `messages.create` in the whole server. Two functions reach it: `generateSection()` for news, `generateAttention()` for email and milestones. That single choke point is what makes validation, retries, batching and error mapping enforceable in one place. **Adding a second call site means routing it through `llm.js` instead.**

Used only where judgement is genuinely required (turning a headline into a bullet, judging a thread, judging a calendar event); never for anything code can do (fetching, filtering, prices, sorting, capping).

### Google APIs — the plumbing

Two scopes, both **read-only** (`calendar.readonly`, `gmail.readonly`) — the dashboard cannot send mail or change an event even if something went wrong. Four calls total: `calendarList.list` + `events.list`, `threads.list` + `threads.get`. Auth is a refresh token in `.env`, independent of any MCP connector, which is what lets cron work with no Claude session open.

### Which API powers which section

| Section | Data from | Anthropic? | Refreshed by | Cost per run |
|---|---|---|---|---|
| Today / Tomorrow | **Google Calendar** | no | Refresh Calendar · cron every 30 min | free |
| Needs Attention — email groups | **Gmail** | **yes** — judges each changed thread | Refresh Attention · cron 3×/day | ~$0 if nothing changed |
| Needs Attention — *Coming up* | **Google Calendar** (14-day lookahead) | **yes** — picks what is life-admin important | same as above | folded into the same call |
| Needs Attention — *Most important tasks* | you typed or dictated them | no | never — user content | free |
| Daily Todos | hardcoded list | no | never | free |
| Major News / Tech / Everything Else | **RSS** (8 outlets) | **yes** — writes the bullets | Refresh Stories · cron 2×/day | ~$0.03–0.04 per stale section |
| Stocks & Markets — the numbers | **Yahoo Finance + CoinGecko** | no | Refresh Stories | free |
| Stocks & Markets — the sentences | RSS + those numbers | **yes** | Refresh Stories | ~$0.03 |
| Clock | your device | no | ticks every second | free |

## Why it was rebuilt

The old `brief.html` was a static document Claude typed by hand. It had no network code — the "Sync" buttons copied a phrase to the clipboard for you to paste back into a Claude session. On Aug 1 at 11 PM it still read "Friday · July 31 2026": the date was hardcoded markup, the file hadn't been regenerated in 31 hours, and the 5-minute auto-reload made it *look* live while serving stale data. The live clock and the staleness banner exist specifically so that can't recur.

Full history is in `decisions/log.md`.

## Data sources

- **Google Calendar** — all calendars, today + tomorrow. Only `Urgent reminders & tasks` counts as deadline-shaped for Needs Attention.
- **Gmail** — inbox + sent, last 2 days, **full message bodies** (needed to judge whether a thread is actually unresolved).
- **RSS** — NPR, CBS News, PBS NewsHour, CBC, TechCrunch, CNBC, Yahoo Finance, The Daily Star. Feeds are declared in `server/fetch/news.js` with the sections each can supply.
- **Quotes** — Yahoo Finance chart endpoint (AAPL, MSFT, GOOGL, META, NVDA, AMZN) and CoinGecko (BTC). Keyless, no extra credential.

Known feed notes: PBS's own `/feed/rss/news` serves malformed XML — the FeedBurner mirror is used instead. WSJ's `RSSMarketsMain` still responds but has served nothing newer than Jan 2025, so it is deliberately excluded. Article age cutoff is 4 days, not 3, because markets go quiet over a weekend.

**Privacy note:** Needs Attention sends full email bodies for changed threads to the Claude API over a 30-day window — that is what lets it distinguish a resolved thread from an open one. If Shafaaf wants this narrowed, the fallback is subjects-plus-snippets for the backfill with full bodies only for recent threads.

## Needs Attention — how it works

Judgment, not a fixed query. The criteria live here in prose because `server/llm.js` reads this section at runtime and puts it in the prompt — so this file is the single source of truth, and **editing this section changes behaviour**. It is code in prose form, not documentation.

It is a **tracker, not a snapshot**: threads persist across refreshes and leave only when resolved or when they go quiet for 30 days.

### Groups

**1. They're waiting on you** — someone asked Shafaaf something and he hasn't answered. The action is *write a reply*.

**2. You're waiting on them** — Shafaaf wrote and nobody has come back to him. Include these regardless of urgency; no deadline is required to qualify, and these are exactly the things that go stale silently. Phrase as "still waiting to hear back". The action is *chase it*.

**3. Coming up** — genuinely important life-admin events in the next 14 days.

### What counts as important for group 3

The bar is *adult-life consequential*, not *on the calendar*. Include things like a vaccination or medical appointment, a first day at daycare/school/work, a visa/immigration or government appointment, a real deadline with consequences, a flight, or a lease/contract date.

Exclude routine recurring life: football fixtures, language or tutoring classes, regular prayers, standing lectures. The calendar an event lives on is a **hint, not the rule** — a vaccination may well sit on an ordinary calendar, and a routine class can sit on a calendar named "urgent". Judge the event itself.

### Priority (groups 1 and 2 only)

Every thread verdict also carries a `priority` of `high`, `medium`, or `low`. This is judgment, weighted toward consequence and time-sensitivity, not dollar value:

- **High regardless of dollar value:** life-admin and time-sensitive items — daycare, medical, visa/immigration, a real deadline with consequences. Same bar as group 3's "adult-life consequential" test.
- **Low by default:** routine transactional mail — subscription notices, receipts, automated confirmations — *unless* it names a concrete dollar amount above roughly $100, in which case raise it to medium or high depending on how consequential that amount is.
- Milestones (group 3) are not prioritized this way — they're already curated to at most 5 and ordered by date.

### Resolution

When a tracked thread changes, re-judge it and return `resolved` if the loose end is genuinely closed — he sent the reply that was owed, or the reply he was waiting for arrived.

Do **not** treat "the last message is from Shafaaf" as resolution on its own. Replying *"will look into this"* closes nothing. Read what was actually said.

### Verification and exclusions

- Read the whole thread, not the snippet, before deciding anything.
- Drop promotional mail, newsletters, receipts, and automated notifications with no real ask attached.
- Exclude anything already visible on the Today/Tomorrow cards.

### Format

Each item is a bold title linked to its source, plus **one sentence** naming who and what the concrete ask is. Max **10 email items** across groups 1 and 2 combined, highest priority first and newest activity as the tiebreaker; max **5** calendar milestones. An empty group is a fine answer — never pad it.

### How the incremental part works (implementation)

- `state.attention.lastSyncAt` drives the Gmail window. Cold start uses `newer_than:30d`; after that it is `after:YYYY/MM/DD` derived from the last sync **minus a one-day overlap buffer** — Gmail's `after:` is date-granular, so without the buffer mail arriving late on sync day would fall in a gap and never be seen.
- Each thread carries a fingerprint (`lastMessageId:messageCount`). Unchanged fingerprint means nothing happened, the existing verdict is kept, and **no model call is made**.
- The 30-day backfill can return 100+ threads. Asking for a verdict on all of them at once overflows `max_tokens` and returns nothing usable, so judgement is **batched in 15s**. A typical incremental run is a single batch.
- Threads the model declines to judge are recorded in `attention.resolved` with their fingerprint. Without that they would look new on every future refresh and be paid for repeatedly.
- Resolved and ignored decisions are kept (not deleted) so a wrong call is auditable, and both age out after 30 days of silence.

### Your tasks

Manually added items live in `state.manualTasks` on the server, not in `localStorage`, so they survive a browser reset and are visible to any client. **No refresh ever writes them** — the same standing rule that protects Daily Todos.

## News sections — how they work

Also read at runtime by `llm.js`.

- **Order on the page:** Major News → Tech, AI & Research → Stocks & Markets → Everything Else.
- **Major News** — anything breaking and major that everyone should know about. Not disaster-specific.
- **Tech, AI & Research** — industry moves plus AI/ML research. Substance over product launches.
- **Stocks & Markets** — big tech + Bitcoin. Read-only; never suggests or implies a trade, never gives investment advice.
- **Everything Else** — grouped under subheadings: Politics & Economy (USA/Canada/Bangladesh), Wars & Global Affairs, Jobs Market.
- **Per bullet:** a short plain-language headline (visible), plus a 2-3 sentence detail, one concrete example, and the source — all revealed in a popup on click or Enter/Space. Sources are never shown in the main list, which keeps it scannable.
- 4-6 bullets per section, 2-3 per subheading. The whole page should read in well under 20 minutes — a cap, not a target.

## Incremental refresh

"Refresh Stories" is cheap by design. Re-fetching RSS is free, so it always happens; the Claude call is the expensive part.

- Each section remembers every article URL it was **offered** (not just the ones it cited — otherwise a declined story looks new forever and re-triggers a paid call every time).
- A section with no new articles is **skipped entirely**: no API call, no cost, bullets untouched.
- Markets additionally regenerates if any tracked price moved ≥3%, since a big move can make existing wording wrong even with no new article.
- An empty section always regenerates, so nothing stays permanently blank.
- State lives in `server/cache/state.json`, written atomically (temp file + rename) so a crash mid-write can't look like "no cache" and trigger a full paid regeneration.

The UI reports what happened — e.g. *"tech, markets updated · 2 unchanged (2 model calls)"* — because a fast refresh that correctly did nothing would otherwise look broken.

## Daily Todos

**Static content — never generated, never reworded.** Six fixed items, persisted in `localStorage` under `dashboard-todos-YYYY-MM-DD` (America/Toronto), so they reset automatically at 6am Toronto time (not midnight — the key is computed from the instant 6h earlier). The `data-todo-id` values (`face-routine`, `supplements`, `hair-routine`, `five-daily-prayers`, `football-dribbling`, `protein-shake`) are what saved state is keyed on — renaming one silently discards it. Adding a habit is a deliberate one-time edit; ask first.

## Setup

See `server/SETUP.md`. You need a Google Cloud OAuth client (Calendar + Gmail, read-only) and an Anthropic API key in `server/.env`. Nothing works until those exist — the UI says so plainly rather than showing empty cards.

## Running it

```bash
cd server && npm start
```

Then open http://localhost:3000. For frontend development, `cd web && npm run dev` serves on :5173 and proxies `/api` to :3000.

Rebuild the frontend after UI changes: `cd web && npm run build`.

Server code changes reload automatically under `cd server && npm run dev`. **`.env` changes do not** — it is read once at startup, so a credential edit always needs a restart.

Manual refresh without the browser:

```bash
cd server && npm run refresh:calendar   # or refresh:attention, refresh:stories, or refresh
```

## API

- `GET /api/state` — everything the dashboard renders
- `POST /api/refresh/calendar` — Today/Tomorrow only
- `POST /api/refresh/attention` — incremental email tracker + milestones
- `POST /api/refresh/stories` — news + markets
- `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id` — manual tasks
- `POST /api/attention/threads/:threadId/dismiss` — manually dismiss a tracked thread (writes `resolved` with `why: 'user_dismissed'`, same ledger the automatic paths use)
- `POST /api/attention/milestones/dismiss` — body `{ href }`, manually dismiss a calendar milestone

**The three refreshes are independent and safe to run at the same time.** Each does its slow work first, then patches only the keys it owns through `cache.update()`, which serialises the read-modify-write. A plain load/modify/save would let a slower refresh overwrite a faster one's result — that was a real bug, and there is a scripted test for it.

### Background service — blocked by macOS

Running this as a `launchd` agent **does not currently work**, because the project lives under `~/Desktop`. A LaunchAgent has no TCC identity, and reading file *contents* from `~/Desktop` hangs indefinitely — the process starts, burns no CPU, and never reaches `app.listen`. (Listing the path succeeds, which makes it look fine at a glance; reading it does not.) An earlier `EX_CONFIG (78)` failure had a separate cause: launchd could not create its log files inside `~/Desktop` either, which is why the plist writes to `~/Library/Logs/dashboard/`.

A prepared plist is at `~/Library/LaunchAgents/com.shafaaf.dashboard.plist` but is **not loaded**. Three ways forward, none of which should be chosen silently:

1. **Move `server/` out of `~/Desktop`** (e.g. `~/Library/Application Support/dashboard/`) and point the plist at it. Cleanest; splits code from the repo.
2. **Grant Full Disk Access to the node binary** in System Settings → Privacy & Security. Note this grants *every* node process full disk access, which is a broad permission for one dashboard.
3. **Don't use launchd** — run `npm start` when you want it, or add it as a Login Item.

## Cron

Times are `America/Toronto`, set in `index.js`. Cron only fires while the server is running (see the launchd blocker below).

| Job | Schedule | Why that cadence |
|---|---|---|
| `calendar` | `*/30 6-23 * * *` — every 30 min, 6am–11pm | free, so run it often; overnight is pointless |
| `attention` | `20 7,13,19 * * *` — 7:20am, 1:20pm, 7:20pm | morning / midday / evening check-ins; usually $0 because nothing changed |
| `stories` | `15 6,17 * * *` — 6:15am, 5:15pm | before the day starts and after markets close |

All three are safe to overlap with each other and with button presses — see the concurrency invariant above. Buttons remain the primary path; cron is the safety net so the page is already current when opened.

## Tuning knobs

Every number that shapes behaviour lives as a named constant, not a literal. Change these rather than restructuring code:

| Constant | File | Value | What it controls |
|---|---|---|---|
| `BATCH_SIZE` | `llm.js` | 15 | verdicts per model call — **load-bearing**, see Gotchas |
| `CONSIDER_TOP_N` | `cache.js` | 12 | how many newest articles count as "new material" |
| `MATERIAL_MOVE_PCT` | `cache.js` | 3 | price move that makes markets prose stale on its own |
| `THREAD_TTL_DAYS` | `cache.js` | 30 | when a dormant thread stops being tracked |
| `MAX_EMAIL_ITEMS` | `cache.js` | 10 | cap across both email groups (milestones/tasks capped separately) |
| `BACKFILL_DAYS` / `OVERLAP_DAYS` | `fetch/gmail.js` | 30 / 1 | cold-start window · re-read buffer |
| `MAX_THREADS_BACKFILL` / `_INCREMENTAL` | `fetch/gmail.js` | 60 / 25 | per-run thread ceilings |
| `MAX_BODY_CHARS` | `fetch/gmail.js` | 1200 | per-message text sent to the model |
| `MAX_AGE_DAYS` | `fetch/news.js` | 4 | article staleness cutoff (4, not 3, to survive weekends) |
| `DEADLINE_CALENDARS` | `fetch/calendar.js` | `['Urgent reminders & tasks']` | importance *hint* to the model, not a rule |

## Gotchas that have already cost time

- **`.env` is read once at startup.** Editing it does nothing until restart — not even under `npm run dev`, since watch mode only tracks `require`d files. The dashboard once reported a key it no longer had because of this.
- **A brand-new Anthropic key can 401 for a few seconds** before activating. Not a bad paste.
- **Batching is load-bearing.** 100+ verdicts in one call overflows `max_tokens` and returns nothing usable. Judgement is batched in 15s.
- **Gmail's `after:` is date-granular**, hence the one-day overlap buffer. Without it, mail arriving late on sync day falls in a permanent gap.
- **Rebuild the frontend** (`cd web && npm run build`) or served changes won't appear.
- **`node --check` does not catch missing imports.** It validates syntax only. A component was once used in `App.jsx` with no import statement — every file passed `--check` and the app was blank in the browser. Run the actual build before calling a UI change done.
- **The model sometimes returns an array-shaped field as a JSON *string*.** `.slice(0, 4)` silently succeeds on a string and `.filter` then throws. `asArray()` in `llm.js` normalises this at the source — don't bypass it.
- **PBS's own RSS is malformed** (FeedBurner mirror used instead); **WSJ's markets feed is dead** since Jan 2025 and is deliberately excluded.
- **Yahoo's `meta.chartPreviousClose` is not yesterday's close** over a multi-day range — it's the close before the whole range, which once reported a weekly move as a daily one (MSFT +21.75% instead of +3.02%). `priorClose` is derived from the `indicators.quote[0].close` series instead.
- **The launchd job and a manually-started server fight over port 3000.** `com.shafaaf.dashboard` runs continuously in the background (see Open items) with `KeepAlive`. Starting a second instance by hand (`npm start`/`npm run dev`) — including for local testing — throws `EADDRINUSE`, and because `KeepAlive` only restarts on a *successful* exit, launchd will not quietly recover; check `launchctl list | grep dashboard` and `~/Library/Logs/dashboard/error.log` before assuming a crash is your code. Stop the running job first (`launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.shafaaf.dashboard.plist`) before starting another copy, and reload it (`launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.shafaaf.dashboard.plist`) when done.

## Verifying a change

Claims about this project have been wrong before in both directions — a bug reported that wasn't real, and a "done" that didn't build. Check, don't assert:

| Change touched | Prove it with |
|---|---|
| `cache.js` / anything concurrent | `npm test` — must stay 6/6 |
| a refresh path | run it twice back to back; the second must report 0 model calls |
| the reason layer | `npm run refresh:<kind>` from the terminal and read the raw JSON |
| any UI file | `npm run build`, then load the page — syntax checks are not enough |
| news output | every `sourceUrl` must appear in the fetched article set |
| anything at all | `git status --porcelain` must never list `.env` or `state.json` |

## Open items

- **Google consent screen is in Testing mode**, so refresh tokens expire every 7 days. Fix is Publish app (no review needed for these scopes). Symptom when it lapses: calendar and mail go empty while the news sections keep working — re-run `npm run auth`.
- `brief.html` is kept as the visual reference for the port. Archive it once you're happy with the React version.

Done, recorded so nobody re-raises them: the plaintext `temp` credentials file has been deleted, and the Anthropic key was rotated after the leak described in `CLAUDE.md`. **launchd autostart works** — running as `com.shafaaf.dashboard` (`RunAtLoad` + `KeepAlive`) via the private node copy at `~/Library/Application Support/dashboard/node`, granted Full Disk Access. **That grant follows the exact binary — re-copy and re-approve after any Node upgrade**, or autostart breaks silently. See the port-conflict gotcha above before starting a second instance by hand.
