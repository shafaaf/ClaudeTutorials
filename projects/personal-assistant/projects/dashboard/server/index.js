require('dotenv').config();

const path = require('path');
const express = require('express');
const cron = require('node-cron');

const cache = require('./cache');
const { TIMEZONE } = require('./lib/time');
const { refreshCalendar, refreshAttention, refreshStories } = require('./refresh');

const PORT = Number(process.env.PORT) || 3000;
const WEB_DIST = path.join(__dirname, '..', 'web', 'dist');

const app = express();
app.use(express.json());

// Only one refresh of a given kind at a time — a double-click shouldn't buy
// two sets of Claude calls.
const inFlight = {};
function once(kind, fn) {
  if (!inFlight[kind]) {
    inFlight[kind] = fn().finally(() => { inFlight[kind] = null; });
  }
  return inFlight[kind];
}

app.get('/api/state', (req, res) => {
  const state = cache.load();
  res.json({
    ...state,
    // The card renders groups, so do the grouping and capping here rather than
    // making every client re-derive it from the tracked-thread map.
    needsAttention: cache.buildAttentionView(state),
    serverTime: new Date().toISOString(),
    timeZone: TIMEZONE,
    // Reported separately: the two halves fail independently. Stories work with
    // only the Anthropic key, so a missing Google token must not imply the
    // whole dashboard is dead.
    credentials: {
      google: Boolean(process.env.GOOGLE_REFRESH_TOKEN),
      anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  });
});

app.post('/api/refresh/calendar', async (req, res) => {
  try {
    res.json(await once('calendar', refreshCalendar));
  } catch (err) {
    console.error('[api] calendar refresh failed:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/refresh/attention', async (req, res) => {
  try {
    res.json(await once('attention', refreshAttention));
  } catch (err) {
    console.error('[api] attention refresh failed:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/refresh/stories', async (req, res) => {
  try {
    res.json(await once('stories', refreshStories));
  } catch (err) {
    console.error('[api] stories refresh failed:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* ------------------------------------------------------------------ tasks */
// User-authored, so they live in state.json rather than localStorage: they must
// survive a browser reset and be visible to any client. No refresh ever writes
// them — same standing rule that protects Daily Todos.

app.post('/api/tasks', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ ok: false, error: 'text is required' });

  const task = {
    id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    text: text.slice(0, 300),
    createdAt: new Date().toISOString(),
    done: false,
    doneAt: null,
  };
  await cache.update((state) => { state.manualTasks.push(task); });
  res.json({ ok: true, task });
});

app.patch('/api/tasks/:id', async (req, res) => {
  const done = Boolean(req.body?.done);
  let found = false;
  await cache.update((state) => {
    const t = state.manualTasks.find((x) => x.id === req.params.id);
    if (t) {
      found = true;
      t.done = done;
      t.doneAt = done ? new Date().toISOString() : null;
    }
  });
  if (!found) return res.status(404).json({ ok: false, error: 'no such task' });
  res.json({ ok: true });
});

app.delete('/api/tasks/:id', async (req, res) => {
  await cache.update((state) => {
    state.manualTasks = state.manualTasks.filter((x) => x.id !== req.params.id);
  });
  res.json({ ok: true });
});

/* ------------------------------------------------------- attention dismiss */
// Manual removal from Needs Attention (Task 5b). Same ledger shape as
// automatic resolution, just a different `why` tag — see refresh.js's
// applyArchivedDismissals for the automatic (Gmail-archive) counterpart.

app.post('/api/attention/threads/:threadId/dismiss', async (req, res) => {
  const { threadId } = req.params;
  let found = false;
  await cache.update((state) => {
    const known = state.attention.threads[threadId];
    if (!known) return;
    found = true;
    delete state.attention.threads[threadId];
    state.attention.resolved[threadId] = {
      at: new Date().toISOString(), fingerprint: known.fingerprint, why: 'user_dismissed',
    };
  });
  if (!found) return res.status(404).json({ ok: false, error: 'no such tracked thread' });
  res.json({ ok: true });
});

app.post('/api/attention/milestones/dismiss', async (req, res) => {
  const href = String(req.body?.href || '').trim();
  if (!href) return res.status(400).json({ ok: false, error: 'href is required' });

  await cache.update((state) => {
    const list = state.attention.dismissedMilestones || [];
    if (!list.includes(href)) list.push(href);
    // Bounded like other unbounded-growth lists in cache.js (e.g. seenUrls) —
    // milestones don't need a TTL since they age out of the 14-day lookahead
    // window on their own, but the dismissed-href list itself shouldn't grow
    // forever.
    state.attention.dismissedMilestones = list.slice(-100);
  });
  res.json({ ok: true });
});

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Built frontend. In dev, Vite serves on its own port and proxies /api here.
app.use(express.static(WEB_DIST));
app.get(/^(?!\/api\/).*/, (req, res) => {
  res.sendFile(path.join(WEB_DIST, 'index.html'), (err) => {
    if (err) res.status(503).send('Frontend not built yet — run `npm run build` in ../web.');
  });
});

function schedule(expr, label, fn) {
  cron.schedule(expr, () => {
    console.log(`[cron] ${label} starting`);
    fn()
      .then((r) => console.log(`[cron] ${label} done:`, JSON.stringify(r)))
      .catch((e) => console.error(`[cron] ${label} failed:`, e.message));
  }, { timezone: TIMEZONE });
}

// Calendar is cheap (no model call) so it runs often. Attention and stories
// each cost a Claude call, so they run a few times a day and rely on the
// buttons in between. All three are independent and safe to overlap.
schedule('*/30 6-23 * * *', 'calendar', refreshCalendar);
schedule('20 7,13,19 * * *', 'attention', refreshAttention);
schedule('15 6,17 * * *', 'stories', refreshStories);

app.listen(PORT, () => {
  console.log(`Dashboard on http://localhost:${PORT}`);
  console.log(`Calendar/mail every 30 min (6am-11pm ${TIMEZONE}); stories at 6:15am and 5:15pm.`);
});
