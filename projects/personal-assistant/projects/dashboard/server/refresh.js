// Orchestrates the three refresh paths. They are meant to be runnable at the
// same time, so each one does its slow work first and only then patches the
// keys it owns via cache.update() — see the note in cache.js about why a plain
// load/modify/save loses data when two refreshes overlap.
//
// All three are safe to run repeatedly: on failure they leave the previous good
// state in place rather than blanking it.

const cache = require('./cache');
const { fetchCalendar, fetchUpcoming } = require('./fetch/calendar');
const { fetchMail } = require('./fetch/gmail');
const { fetchNews } = require('./fetch/news');
const { fetchMarkets } = require('./fetch/markets');
const { generateSection, generateAttention } = require('./llm');

const UPCOMING_DAYS = 14;

/* ------------------------------------------------------------- calendar */

// Today/Tomorrow cards only. Email is no longer part of this — Needs Attention
// has its own button so each one owns exactly one data source.
async function refreshCalendar() {
  const calendar = await fetchCalendar();

  await cache.update((state) => {
    state.calendar = calendar;
    state.calendarSyncedAt = new Date().toISOString();
  });

  return {
    ok: true,
    todayCount: calendar.today.events.length,
    tomorrowCount: calendar.tomorrow.events.length,
  };
}

/* ------------------------------------------------------------ attention */

async function refreshAttention() {
  const before = cache.load();
  const since = before.attention?.lastSyncAt ? new Date(before.attention.lastSyncAt) : null;

  const [mail, upcoming] = await Promise.all([
    fetchMail({ since }),
    fetchUpcoming(UPCOMING_DAYS),
  ]);

  const plan = cache.planAttentionWork(before, mail.threads);

  // Milestones are cheap to re-pick but still cost a model call, so only pay
  // when a thread actually moved or nothing has been picked yet.
  const noMilestonesYet = (before.attention?.milestones || []).length === 0;
  const needLLM = plan.needsLLM || noMilestonesYet;

  if (!needLLM) {
    await cache.update((state) => {
      state.attention.lastSyncAt = new Date().toISOString();
    });
    return {
      ok: true, mode: mail.mode, query: mail.query,
      changed: 0, unchanged: plan.unchanged.length,
      added: 0, resolved: 0, llmCalls: 0,
      reason: 'no threads changed',
    };
  }

  const existing = Object.entries(before.attention?.threads || {})
    .map(([threadId, t]) => ({ threadId, group: t.group, title: t.title }));

  const out = await generateAttention({ changed: plan.changed, upcoming, existing });

  if (!out.ok) {
    // Keep what was already there rather than emptying the card on a bad round.
    await cache.update((state) => { state.attention.stale = true; });
    return {
      ok: false, mode: mail.mode, error: 'model output failed validation — kept previous items',
      changed: plan.changed.length, unchanged: plan.unchanged.length, llmCalls: 2,
    };
  }

  const byId = new Map(mail.threads.map((t) => [t.threadId, t]));
  let added = 0;
  let resolvedCount = 0;

  await cache.update((state) => {
    const now = new Date().toISOString();
    const tracked = state.attention.threads;

    for (const verdict of out.threads) {
      const source = byId.get(verdict.threadId);
      if (!source) continue;

      if (verdict.verdict === 'resolved' || verdict.verdict === 'ignore') {
        if (tracked[verdict.threadId]) resolvedCount += 1;
        delete tracked[verdict.threadId];
        // Remember the decision instead of forgetting it, so a wrong call is
        // auditable and the thread doesn't get re-judged until it moves again.
        state.attention.resolved[verdict.threadId] = {
          at: now, fingerprint: source.fingerprint, why: verdict.verdict,
        };
        continue;
      }

      if (!tracked[verdict.threadId]) added += 1;
      tracked[verdict.threadId] = {
        fingerprint: source.fingerprint,
        group: verdict.verdict,
        title: verdict.title,
        sentence: verdict.sentence,
        href: source.href,
        lastActivityAt: source.lastActivityAt,
        firstSeenAt: tracked[verdict.threadId]?.firstSeenAt || now,
      };
      delete state.attention.resolved[verdict.threadId];
    }

    // Any thread we sent for judgement but got no verdict back on is recorded
    // as ignored at its current fingerprint. Without this it would look "new"
    // on every subsequent refresh and be paid for again and again.
    const judged = new Set(out.threads.map((v) => v.threadId));
    for (const t of plan.changed) {
      if (judged.has(t.threadId) || tracked[t.threadId]) continue;
      state.attention.resolved[t.threadId] = {
        at: now, fingerprint: t.fingerprint, why: 'unjudged',
      };
    }

    // Unchanged threads keep their existing entry untouched; just refresh the
    // activity stamp so they don't age out while still being live.
    for (const t of plan.unchanged) {
      if (tracked[t.threadId]) tracked[t.threadId].lastActivityAt = t.lastActivityAt;
    }

    state.attention.milestones = out.milestones;
    state.attention.lastSyncAt = now;
    state.attention.updatedAt = now;
    state.attention.stale = false;

    cache.pruneAttention(state);
  });

  return {
    ok: true, mode: mail.mode, query: mail.query,
    changed: plan.changed.length, unchanged: plan.unchanged.length,
    added, resolved: resolvedCount,
    milestones: out.milestones.length,
    llmCalls: out.calls || 1,
  };
}

/* -------------------------------------------------------------- stories */

// News + markets, incrementally. Sections with no new material are skipped
// outright — that skip is the whole point, so it is reported back explicitly.
async function refreshStories() {
  const before = cache.load();

  const [news, markets] = await Promise.all([fetchNews(), fetchMarkets()]);
  const plan = cache.planSectionWork(before, news.bySection, markets.quotes);

  const updated = [];
  const skipped = [];
  const failed = [];
  let llmCalls = 0;

  // Generate first, write once — keeps the lock held only for the patch.
  const results = [];
  for (const section of cache.SECTIONS) {
    const { needed, reason, candidates } = plan[section];
    if (!needed) {
      skipped.push({ section, reason });
      continue;
    }
    llmCalls += 1;
    const quotes = section === 'markets' ? markets.quotes : null;
    results.push({ section, reason, candidates, out: await generateSection(section, candidates, quotes) });
  }

  await cache.update((state) => {
    state.markets = markets;
    for (const { section, reason, candidates, out } of results) {
      if (out.ok) {
        cache.recordSection(state, section, out.payload, candidates);
        updated.push({ section, reason, pointCount: out.points.length });
      } else {
        // Mark stale but keep the old bullets — a visibly dated section beats
        // an empty one or, worse, one with invented links.
        const existing = state.sections[section];
        cache.recordSection(state, section, existing.points || [], candidates, { stale: true });
        failed.push({ section, reason });
      }
    }
  });

  return { ok: true, updated, skipped, failed, llmCalls, marketsFetchedAt: markets.fetchedAt };
}

async function refreshAll() {
  const [calendar, attention, stories] = await Promise.all([
    refreshCalendar(), refreshAttention(), refreshStories(),
  ]);
  return { calendar, attention, stories };
}

module.exports = { refreshCalendar, refreshAttention, refreshStories, refreshAll };
