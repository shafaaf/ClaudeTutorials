import { useCallback, useEffect, useState } from 'react';
import Clock from './components/Clock';
import RefreshBar from './components/RefreshBar';
import { DayCard, NeedsAttention, DailyTodos } from './components/Cards';
import { DigestCard, GroupedDigestCard, QuoteStrip, DigestModal } from './components/Digest';
import { GlobeIcon, ChipIcon, ChartIcon, LayersIcon } from './components/icons';
import AddTaskModal from './components/AddTaskModal';

const TZ = 'America/Toronto';
const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);

function headline(state) {
  const n = state?.calendar?.today?.events?.length ?? 0;
  if (n === 0) return 'Nothing on the calendar today.';
  if (n === 1) return 'One thing on the calendar today, otherwise open.';
  return `${n} things on the calendar today.`;
}

export default function App() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [modalPoint, setModalPoint] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setState(await res.json());
      setError(null);
    } catch (err) {
      // Showing an explicit failure beats rendering last-known data as if it
      // were current — that silent staleness is what this rebuild fixes.
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Manual tasks live on the server, so every edit round-trips and then
  // re-reads state — that keeps a second open tab in sync rather than letting
  // the two drift apart.
  const mutateTask = useCallback(async (path, options) => {
    try {
      await fetch(`/api/tasks${path}`, options);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }, [load]);

  const addTask = useCallback((text) => mutateTask('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  }), [mutateTask]);

  const toggleTask = useCallback((id, done) => mutateTask(`/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done }),
  }), [mutateTask]);

  const deleteTask = useCallback((id) => mutateTask(`/${id}`, { method: 'DELETE' }), [mutateTask]);

  // Manual dismiss for Needs Attention rows. Threads and milestones live under
  // different routes/payload shapes, so branch on kind rather than trying to
  // force one endpoint to handle both.
  const dismissAttentionItem = useCallback(async (kind, idOrHref) => {
    try {
      if (kind === 'thread') {
        await fetch(`/api/attention/threads/${encodeURIComponent(idOrHref)}/dismiss`, { method: 'POST' });
      } else {
        await fetch('/api/attention/milestones/dismiss', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ href: idOrHref }),
        });
      }
      await load();
    } catch (err) {
      setError(err.message);
    }
  }, [load]);

  // Poll the cached state so a tab left open picks up whatever the cron wrote.
  // This only reads server-side cache — no Google call, no Claude call, no cost —
  // so it is safe to run often. Skipped while the tab is hidden.
  useEffect(() => {
    const tick = () => { if (!document.hidden) load(); };
    const id = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load]);

  if (error && !state) {
    return (
      <div className="page">
        <div className="banner">
          <strong>Can't reach the dashboard server.</strong>{' '}
          Start it with <code>npm start</code> in <code>server/</code>, then reload. ({error})
        </div>
      </div>
    );
  }

  if (!state) return <div className="page" />;

  const sections = state.sections || {};
  // The calendar data was generated for a specific day; if that day is no
  // longer today, say so instead of presenting it as current.
  const calendarDay = state.calendar?.today?.dateKey;
  const staleCalendar = calendarDay && calendarDay !== dayKey(new Date());

  return (
    <div className="page">
      <div className="header">
        <div>
          <Clock />
          <div className="headline">{headline(state)}</div>
        </div>
      </div>

      <RefreshBar state={state} onRefreshed={load} />

      {state.credentials && !state.credentials.anthropic && (
        <div className="banner">
          <strong>Anthropic API key missing.</strong>{' '}
          Add <code>ANTHROPIC_API_KEY</code> to <code>server/.env</code> — the news
          and Needs Attention text can't be written without it.
        </div>
      )}

      {state.credentials && !state.credentials.google && (
        <div className="banner">
          <strong>Google account not connected.</strong>{' '}
          Calendar and email cards stay empty until you run <code>npm run auth</code> in{' '}
          <code>server/</code> and paste the token into <code>.env</code>. The news
          sections below work regardless.
        </div>
      )}

      {staleCalendar && (
        <div className="banner">
          <strong>Calendar is out of date.</strong>{' '}
          These events are for {state.calendar.today.dateLabel}, which isn't today.
          Hit Refresh Calendar.
        </div>
      )}

      {error && (
        <div className="banner">
          <strong>Last refresh failed.</strong> Showing the most recent good data. ({error})
        </div>
      )}

      <div className="grid">
        <DayCard className="c-today" title="Today" day={state.calendar?.today} />
        <DayCard className="c-tomorrow" title="Tomorrow" day={state.calendar?.tomorrow} />
        {/* Todos stays in the first row with Today/Tomorrow. Needs Attention is
            full-width, so anything after it in the DOM lands on the next row. */}
        <DailyTodos />
        <NeedsAttention
          attention={state.needsAttention}
          tasks={state.manualTasks}
          onToggleTask={toggleTask}
          onDeleteTask={deleteTask}
          onAddTask={() => setAddOpen(true)}
          onDismiss={dismissAttentionItem}
        />

        <DigestCard
          className="c-majornews" icon={<GlobeIcon />} title="Major News"
          section={sections.majornews} onOpen={setModalPoint}
        />
        <DigestCard
          className="c-tech" icon={<ChipIcon />} title="Tech, AI & Research"
          section={sections.tech} onOpen={setModalPoint}
        />
        <DigestCard
          className="c-markets" icon={<ChartIcon />} title="Stocks & Markets"
          section={sections.markets} onOpen={setModalPoint}
        >
          <QuoteStrip quotes={state.markets?.quotes} />
        </DigestCard>
        <GroupedDigestCard
          className="c-everything" icon={<LayersIcon />} title="Everything Else"
          section={sections.everything} onOpen={setModalPoint}
        />
      </div>

      <DigestModal point={modalPoint} onClose={() => setModalPoint(null)} />
      <AddTaskModal open={addOpen} onClose={() => setAddOpen(false)} onAdd={addTask} />
    </div>
  );
}
