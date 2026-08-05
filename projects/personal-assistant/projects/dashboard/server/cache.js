// Persistent dashboard state + the incremental-refresh decision.
//
// This is what makes "Refresh Stories" cheap. Re-fetching RSS costs nothing,
// so we always do that; the expensive part is the Claude call. For each section
// we remember which article URLs we already wrote about, and if a refresh turns
// up nothing new, that section is skipped entirely — no API call, no cost, and
// its existing bullets are left exactly as they were.

const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.join(__dirname, 'cache');
const STATE_PATH = path.join(CACHE_DIR, 'state.json');

const SECTIONS = ['majornews', 'tech', 'markets', 'everything'];

// How many of a section's newest articles are considered when deciding whether
// there is "new material". Looking at the whole feed would mean an article
// aging off the bottom of the list counts as a change.
const CONSIDER_TOP_N = 12;

// Markets prose is regenerated when a price move is big enough to make the
// existing wording wrong, even if no new article appeared.
const MATERIAL_MOVE_PCT = 3;

// Email threads with no activity for this long stop being tracked, so state
// can't grow without bound.
const THREAD_TTL_DAYS = 30;

// Combined cap across the two email groups. Calendar milestones and the user's
// own tasks are capped separately — they aren't competing for the same space.
const MAX_EMAIL_ITEMS = 10;

// Sort rank for the priority tier the model assigns each thread (llm.js
// ATTENTION_SCHEMA). Higher sorts first. An item with no priority (e.g. cached
// from before this field existed) ranks below "low" until its next verdict.
const PRIORITY_RANK = { high: 3, medium: 2, low: 1 };

function emptyState() {
  return {
    version: 2,
    calendar: null,
    mailSyncedAt: null,
    markets: null,

    // Needs Attention is a tracker, not a snapshot: threads persist across
    // refreshes and only leave when resolved or aged out.
    attention: {
      lastSyncAt: null,        // drives the incremental Gmail window
      threads: {},             // threadId -> { fingerprint, group, title, href, sentence, ... }
      milestones: [],          // important upcoming calendar events
      resolved: {},            // threadId -> ISO date; kept so a wrong call is auditable
      dismissedMilestones: [], // hrefs the user manually dismissed; no TTL needed, events age out of the 14-day window naturally
      updatedAt: null,
    },

    // User-authored. Never written by a refresh.
    manualTasks: [],

    sections: SECTIONS.reduce((acc, key) => {
      acc[key] = { points: [], seenUrls: [], updatedAt: null, stale: false };
      return acc;
    }, {}),
  };
}

function load() {
  const base = emptyState();
  try {
    const raw = fs.readFileSync(STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    // Merge onto a fresh shape so a state file written by an older version
    // doesn't leave newly-added keys undefined.
    return {
      ...base,
      ...parsed,
      sections: { ...base.sections, ...(parsed.sections || {}) },
      attention: { ...base.attention, ...(parsed.attention || {}) },
      manualTasks: Array.isArray(parsed.manualTasks) ? parsed.manualTasks : [],
    };
  } catch {
    return base;
  }
}

function save(state) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  // Write-then-rename so a crash mid-write can't leave a truncated state file
  // that would look like "no cache" and trigger a full paid regeneration.
  const tmp = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_PATH);
  return state;
}

// The three refreshes are meant to run at the same time, and they all share one
// state file. Doing load() -> slow work -> save() means the slower one writes
// state it read before the faster one finished, silently discarding it.
//
// So: do the slow work first, then call update() with a function that patches
// only the keys that refresh owns. The read-modify-write below is serialised
// through a promise chain, and always re-reads from disk, so concurrent
// refreshes compose instead of clobbering each other.
//
// (save()'s temp-file-and-rename protects against torn writes — a different
// failure from the lost update this guards.)
let queue = Promise.resolve();

function update(patchFn) {
  const run = queue.then(async () => {
    const fresh = load();
    const result = await patchFn(fresh);
    save(fresh);
    return result;
  });
  // Keep the chain alive even if one patch throws, otherwise a single failure
  // would deadlock every later write.
  queue = run.catch(() => {});
  return run;
}

// Which sections actually have new material worth paying for?
function planSectionWork(state, newsBySection, marketQuotes) {
  const plan = {};

  for (const section of SECTIONS) {
    const cached = state.sections[section] || { points: [], seenUrls: [] };
    const seen = new Set(cached.seenUrls || []);
    const candidates = (newsBySection[section] || []).slice(0, CONSIDER_TOP_N);
    const fresh = candidates.filter((a) => !seen.has(a.link));

    let needed = fresh.length > 0;
    let reason = needed ? `${fresh.length} new article(s)` : 'no new articles';

    // Never leave a section permanently blank just because nothing is new.
    if (!needed && (cached.points || []).length === 0 && candidates.length > 0) {
      needed = true;
      reason = 'section is empty';
    }

    if (section === 'markets' && !needed) {
      const biggest = (marketQuotes || []).reduce(
        (max, q) => Math.max(max, Math.abs(q.changePct || 0)), 0);
      if (biggest >= MATERIAL_MOVE_PCT) {
        needed = true;
        reason = `price move ${biggest.toFixed(1)}% ≥ ${MATERIAL_MOVE_PCT}%`;
      }
    }

    plan[section] = { needed, reason, candidates, freshCount: fresh.length };
  }

  return plan;
}

// Record what the LLM produced, and remember every URL it was offered — not
// just the ones it cited. Otherwise a story it declined would look "new"
// forever and re-trigger a paid call on every single refresh.
function recordSection(state, section, points, offeredArticles, { stale = false } = {}) {
  const previouslySeen = new Set(state.sections[section]?.seenUrls || []);
  for (const a of offeredArticles || []) previouslySeen.add(a.link);

  state.sections[section] = {
    points,
    // Bound the set so it can't grow without limit.
    seenUrls: [...previouslySeen].slice(-400),
    updatedAt: new Date().toISOString(),
    stale,
  };
  return state;
}

/* ------------------------------------------------------------- attention */

// Which fetched threads actually need re-reading by the model?
//
// Same bargain as the news sections: fetching is cheap, thinking is not. A
// thread whose fingerprint is unchanged keeps whatever verdict it already had
// and costs nothing, so a refresh the day after a refresh reads only the mail
// that actually moved.
function planAttentionWork(state, threads) {
  const tracked = state.attention?.threads || {};
  const resolved = state.attention?.resolved || {};

  const changed = [];
  const unchanged = [];

  for (const t of threads) {
    const known = tracked[t.threadId];

    // A resolved thread that has since moved on is worth another look — someone
    // replied again. One that hasn't moved stays closed.
    if (!known && resolved[t.threadId] && resolved[t.threadId].fingerprint === t.fingerprint) {
      continue;
    }

    if (known && known.fingerprint === t.fingerprint) unchanged.push(t);
    else changed.push(t);
  }

  return { changed, unchanged, needsLLM: changed.length > 0 };
}

// Drop threads that have gone quiet, so tracking doesn't accumulate forever.
function pruneAttention(state, now = new Date()) {
  const cutoff = now.getTime() - THREAD_TTL_DAYS * 24 * 3600 * 1000;
  const threads = state.attention.threads || {};
  let dropped = 0;

  for (const [id, t] of Object.entries(threads)) {
    const seen = Date.parse(t.lastActivityAt || t.firstSeenAt || '') || 0;
    if (seen && seen < cutoff) {
      delete threads[id];
      dropped += 1;
    }
  }

  // Bound the resolved ledger too — it exists for auditing, not history.
  const res = state.attention.resolved || {};
  for (const [id, r] of Object.entries(res)) {
    const at = Date.parse(r.at || '') || 0;
    if (at && at < cutoff) delete res[id];
  }

  return dropped;
}

// Highest priority tier first, newest activity as the tiebreak, capped. The
// cap is applied across both email groups together, then split — so one busy
// group can't silently crowd the other out, but the card also can't run away
// in length. Priority ordering happens before the cap so a high-priority item
// can't be pushed out by a pile of low-priority ones with more recent activity.
function buildAttentionView(state) {
  const tracked = state.attention?.threads || {};
  const dismissedMilestones = new Set(state.attention?.dismissedMilestones || []);

  const items = Object.entries(tracked)
    .map(([threadId, t]) => ({ threadId, ...t }))
    .sort((a, b) => {
      const byPriority = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
      if (byPriority) return byPriority;
      return String(b.lastActivityAt || '').localeCompare(String(a.lastActivityAt || ''));
    })
    .slice(0, MAX_EMAIL_ITEMS);

  return {
    waitingOnYou: items.filter((t) => t.group === 'waiting_on_you'),
    waitingOnThem: items.filter((t) => t.group === 'waiting_on_them'),
    milestones: (state.attention?.milestones || []).filter((m) => !dismissedMilestones.has(m.href)),
    stale: Boolean(state.attention?.stale),
    updatedAt: state.attention?.updatedAt || null,
    trackedCount: Object.keys(tracked).length,
  };
}

module.exports = {
  SECTIONS, STATE_PATH, MATERIAL_MOVE_PCT, THREAD_TTL_DAYS, MAX_EMAIL_ITEMS,
  emptyState, load, save, update,
  planSectionWork, recordSection,
  planAttentionWork, pruneAttention, buildAttentionView,
};
