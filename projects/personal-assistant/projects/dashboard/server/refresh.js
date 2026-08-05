// Orchestrates the three refresh paths. They are meant to be runnable at the
// same time, so each one does its slow work first and only then patches the
// keys it owns via cache.update() — see the note in cache.js about why a plain
// load/modify/save loses data when two refreshes overlap.
//
// All three are safe to run repeatedly: on failure they leave the previous good
// state in place rather than blanking it.

const cache = require('./cache');
const { fetchCalendar, fetchUpcoming } = require('./fetch/calendar');
const { fetchMail, checkArchived } = require('./fetch/gmail');
const { fetchNews } = require('./fetch/news');
const { fetchMarkets } = require('./fetch/markets');
const { getClients } = require('./lib/google');
const { generateSection, generateAttention } = require('./llm');

const UPCOMING_DAYS = 14;

// Task 5a: a thread that's been archived out of the inbox stops matching
// `in:inbox ${clause}` in fetch/gmail.js and would otherwise just sit stale in
// the tracker until the 30-day TTL. Delete it and record it in the resolved
// ledger the same way a model-judged resolution is recorded, just with a
// different `why` tag so the two are distinguishable on audit.
function applyArchivedDismissals(state, archivedIds, now) {
  for (const id of archivedIds) {
    const known = state.attention.threads[id];
    if (!known) continue;
    delete state.attention.threads[id];
    state.attention.resolved[id] = { at: now, fingerprint: known.fingerprint, why: 'archived_in_gmail' };
  }
}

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

  const byId = new Map(mail.threads.map((t) => [t.threadId, t]));

  // Only inbox-sourced tracked threads are checked — one that started
  // outbound-only was never expected to match `in:inbox`, so its absence from
  // this run's fetch means nothing about whether it was archived.
  const trackedThreads = before.attention?.threads || {};
  const maybeArchived = Object.entries(trackedThreads)
    .filter(([id, t]) => t.source === 'inbox' && !byId.has(id))
    .map(([id]) => id);

  let archivedIds = new Set();
  if (maybeArchived.length) {
    try {
      const { gmail } = getClients();
      const results = await checkArchived(gmail, maybeArchived);
      archivedIds = new Set(results.filter((r) => r.archived).map((r) => r.threadId));
    } catch (err) {
      // Not fatal — worst case an archived thread waits for the 30-day TTL
      // instead of being dismissed immediately.
      console.error(`[attention] archive check skipped: ${err.message}`);
    }
  }

  const plan = cache.planAttentionWork(before, mail.threads);

  // Milestones are cheap to re-pick but still cost a model call, so only pay
  // when a thread actually moved or nothing has been picked yet.
  const noMilestonesYet = (before.attention?.milestones || []).length === 0;
  const needLLM = plan.needsLLM || noMilestonesYet;

  if (!needLLM) {
    await cache.update((state) => {
      const now = new Date().toISOString();
      applyArchivedDismissals(state, archivedIds, now);
      state.attention.lastSyncAt = now;
    });
    return {
      ok: true, mode: mail.mode, query: mail.query,
      changed: 0, unchanged: plan.unchanged.length,
      added: 0, resolved: 0, archived: archivedIds.size, llmCalls: 0,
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

  let added = 0;
  let resolvedCount = 0;

  await cache.update((state) => {
    const now = new Date().toISOString();
    const tracked = state.attention.threads;

    applyArchivedDismissals(state, archivedIds, now);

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
        priority: verdict.priority,
        href: source.href,
        source: source.source,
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
    added, resolved: resolvedCount, archived: archivedIds.size,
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
