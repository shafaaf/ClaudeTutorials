# Setup

Everything here is one-time. All the code is written — this is just credentials.

## 1. Google Cloud Console (~10 min)

1. [console.cloud.google.com](https://console.cloud.google.com) → create a project (e.g. `personal-dashboard`).
2. **APIs & Services → Library** → enable **Google Calendar API** and **Gmail API**.
3. **APIs & Services → OAuth consent screen**:
   - User type: **External**
   - Scopes: `.../auth/calendar.readonly` and `.../auth/gmail.readonly` (read-only — this app never sends mail or edits your calendar)
   - Test users: add `shafaaf.hossain@gmail.com`
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Desktop app**
   - Copy the **Client ID** and **Client Secret**

> **Testing mode caveat:** while the consent screen stays in "Testing", Google expires refresh tokens after 7 days, and the dashboard will silently stop updating. If that happens, hit **Publish app** on the consent screen — no Google review is needed for read-only personal scopes.

## 2. Anthropic API key

[console.anthropic.com](https://console.anthropic.com) → API Keys → create one. This is what writes the news and Needs Attention text. Budget roughly $0.10–0.15 for a full regeneration; incremental refreshes cost much less, and a refresh with no new articles costs nothing.

## 3. Fill in `.env`

```bash
cd server
cp .env.example .env
```

Paste in `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `ANTHROPIC_API_KEY`. Leave `GOOGLE_REFRESH_TOKEN` blank for now.

`.env` is gitignored. Verify with `git status --porcelain` — it must never appear.

## 4. Mint the refresh token

```bash
npm run auth
```

Open the printed URL, approve access, then copy the `GOOGLE_REFRESH_TOKEN=...` line it prints into `.env`.

## 5. Run

```bash
npm start
```

Open http://localhost:3000, then click **Refresh Calendar** and **Refresh Stories**.

Or from the terminal without the browser:

```bash
npm run refresh
```

## Changing a key later

**Editing `.env` has no effect until the server restarts.** Node reads the file once at startup and keeps the values in memory, so a running server will happily keep using a key you just deleted — and the dashboard will report that key as present.

This is true even under `npm run dev`: watch mode only tracks files that were `require`d, and `.env` is read with `fs.readFileSync`, so it is not watched (verified, not assumed).

```bash
launchctl kickstart -k gui/501/com.shafaaf.dashboard   # if running under launchd
```

Or stop the process and `npm start` again.

Note also that a freshly created Anthropic key can take a few seconds to activate — a `401 API key is invalid` immediately after creating one usually clears on its own.

## Development

| Command | Behaviour |
|---|---|
| `npm start` | Normal run. No reloading — what launchd uses. |
| `npm run dev` | Restarts automatically when any `.js` file changes. Use while editing code. |
| `cd ../web && npm run dev` | Vite on :5173 with true hot reload, proxying `/api` to :3000. |

`npm run dev` restarts on source edits but **not** when `cache/state.json` is written during a refresh — otherwise every refresh would restart the server in a loop.

## Troubleshooting

- **"Credentials not set up yet" banner** — `.env` is missing `GOOGLE_REFRESH_TOKEN` or `ANTHROPIC_API_KEY`.
- **Cards stay empty after a refresh** — check the terminal. Per-source failures are logged (`[calendar]`, `[gmail]`, `[news]`, `[markets]`, `[llm]`) and are deliberately non-fatal, so one dead feed never blocks the rest.
- **A section says "Could not refresh"** — the model returned a source URL that wasn't in the fetched set, twice. The old bullets are kept on purpose rather than showing invented links.
- **Calendar events suddenly stop updating** — most likely the 7-day Testing-mode token expiry above.
