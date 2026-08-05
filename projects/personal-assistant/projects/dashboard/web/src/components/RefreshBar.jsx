import { useState } from 'react';

const fmt = (iso) => (iso
  ? new Date(iso).toLocaleString('en-US', {
      timeZone: 'America/Toronto', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit',
    })
  : 'never');

// Each refresh reports what it actually did. Skips are surfaced rather than
// hidden — a fast, cheap refresh that correctly did nothing would otherwise
// look broken.
function summarize(kind, result) {
  if (!result) return null;
  if (result.error) return { text: result.error, error: true };

  if (kind === 'stories') {
    const { updated = [], skipped = [], failed = [], llmCalls = 0 } = result;
    const parts = [];
    if (updated.length) parts.push(`${updated.map((u) => u.section).join(', ')} updated`);
    if (skipped.length) parts.push(`${skipped.length} unchanged`);
    if (failed.length) parts.push(`${failed.length} failed`);
    if (!parts.length) parts.push('nothing to do');
    return { text: `${parts.join(' · ')} (${llmCalls} model call${llmCalls === 1 ? '' : 's'})`, error: failed.length > 0 };
  }

  if (kind === 'attention') {
    const { changed = 0, unchanged = 0, added = 0, resolved = 0, llmCalls = 0, mode } = result;
    const parts = [];
    if (added) parts.push(`${added} new`);
    if (resolved) parts.push(`${resolved} resolved`);
    if (changed) parts.push(`${changed} re-read`);
    if (unchanged) parts.push(`${unchanged} unchanged`);
    if (!parts.length) parts.push('nothing changed');
    const cost = llmCalls === 0 ? 'no model calls' : `${llmCalls} model call${llmCalls === 1 ? '' : 's'}`;
    return { text: `${mode === 'backfill' ? 'first full scan · ' : ''}${parts.join(' · ')} (${cost})` };
  }

  return { text: `${result.todayCount} today · ${result.tomorrowCount} tomorrow` };
}

const BUTTONS = [
  { kind: 'calendar', label: 'Refresh Calendar' },
  { kind: 'attention', label: 'Refresh Attention' },
  { kind: 'stories', label: 'Refresh Stories' },
];

export default function RefreshBar({ state, onRefreshed }) {
  // Per-kind, not a single value: all three are independent and may run at the
  // same time, so one starting must not blank another's spinner or result.
  const [busy, setBusy] = useState({});
  const [results, setResults] = useState({});

  async function run(kind) {
    setBusy((b) => ({ ...b, [kind]: true }));
    setResults((r) => ({ ...r, [kind]: null }));
    try {
      const res = await fetch(`/api/refresh/${kind}`, { method: 'POST' });
      const body = await res.json();
      setResults((r) => ({ ...r, [kind]: res.ok ? body : { error: body.error || `HTTP ${res.status}` } }));
      await onRefreshed();
    } catch (err) {
      setResults((r) => ({ ...r, [kind]: { error: err.message } }));
    } finally {
      setBusy((b) => ({ ...b, [kind]: false }));
    }
  }

  const stamps = {
    calendar: state?.calendarSyncedAt,
    attention: state?.attention?.lastSyncAt,
    stories: Object.values(state?.sections || {})
      .map((s) => s.updatedAt).filter(Boolean).sort().pop() || state?.markets?.fetchedAt,
  };

  return (
    <div className="sync-bar">
      {BUTTONS.map(({ kind, label }) => {
        const note = summarize(kind, results[kind]);
        return (
          <div className="sync-group-wrap" key={kind}>
            <div className="sync-group">
              <button className="sync-btn" type="button" disabled={busy[kind]} onClick={() => run(kind)}>
                {busy[kind] ? 'Refreshing…' : label}
              </button>
              <span className="sync-time">{fmt(stamps[kind])}</span>
            </div>
            {note && <div className={`sync-note${note.error ? ' error' : ''}`}>{note.text}</div>}
          </div>
        );
      })}
    </div>
  );
}
