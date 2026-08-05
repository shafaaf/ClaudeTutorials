import { useState } from 'react';
import { useTodos } from '../hooks/useTodos';
import { CalendarIcon, AlertIcon, CheckIcon } from './icons';

export function Card({ className, icon, title, children, status }) {
  return (
    <div className={`card ${className}`}>
      <div className="card-header">
        {icon}
        <h2>{title}</h2>
      </div>
      {children}
      {status}
    </div>
  );
}

export function DayCard({ className, title, day }) {
  const events = day?.events || [];
  return (
    <Card className={className} icon={<CalendarIcon />} title={title}>
      <div className="card-date">{day?.dateLabel || '—'}</div>
      {events.length === 0 ? (
        <div className="cal-empty">Nothing on the calendar.</div>
      ) : (
        events.map((ev) => (
          <div className="cal-event" key={ev.id}>
            <div className="cal-event-accent" style={{ background: ev.color }} />
            <div className="cal-event-time">{ev.timeLabel}</div>
            <div className="cal-event-body">
              <div className="cal-event-title">
                <a href={ev.href} target="_blank" rel="noreferrer">{ev.title}</a>
              </div>
              <div className="cal-event-meta">
                {[ev.location, ev.calendarName].filter(Boolean).join(' · ')}
              </div>
            </div>
          </div>
        ))
      )}
    </Card>
  );
}

function AttentionGroup({ heading, items }) {
  if (!items?.length) return null;
  return (
    <>
      <div className="digest-subheading">{heading}</div>
      {items.map((item, i) => (
        <div className="item" key={(item.threadId || item.href) + i}>
          <div className="item-title">
            <a href={item.href} target="_blank" rel="noreferrer">{item.title}</a>
          </div>
          <div className="item-sentence">{item.sentence}</div>
        </div>
      ))}
    </>
  );
}

export function NeedsAttention({ attention, tasks, onToggleTask, onDeleteTask }) {
  const waitingOnYou = attention?.waitingOnYou || [];
  const waitingOnThem = attention?.waitingOnThem || [];
  const milestones = attention?.milestones || [];
  const open = (tasks || []).filter((t) => !t.done);
  const done = (tasks || []).filter((t) => t.done);

  const nothing = !waitingOnYou.length && !waitingOnThem.length
    && !milestones.length && !(tasks || []).length;

  return (
    <Card className="c-attention" icon={<AlertIcon />} title="Needs Attention">
      {attention?.stale && (
        <div className="card-status stale">Last refresh failed — showing previous items.</div>
      )}

      {nothing && <div className="empty-note">Nothing needs your attention right now.</div>}

      <div className="attention-grid">
        <div className="attention-col">
          <AttentionGroup heading="They're waiting on you" items={waitingOnYou} />
          {!waitingOnYou.length && (
            <>
              <div className="digest-subheading">They're waiting on you</div>
              <div className="empty-note">Nobody's waiting on a reply.</div>
            </>
          )}
        </div>

        <div className="attention-col">
          <AttentionGroup heading="You're waiting on them" items={waitingOnThem} />
          {!waitingOnThem.length && (
            <>
              <div className="digest-subheading">You're waiting on them</div>
              <div className="empty-note">Nothing outstanding.</div>
            </>
          )}
        </div>

        <div className="attention-col">
          <AttentionGroup heading="Coming up" items={milestones} />

          <div className="digest-subheading">Most important tasks</div>
          {!open.length && !done.length && (
            <div className="empty-note">Nothing added yet — use “Add task” up top.</div>
          )}
          {open.map((t) => (
            <div className="task-row" key={t.id}>
              <input type="checkbox" checked={false} onChange={() => onToggleTask(t.id, true)} />
              <span className="task-text">{t.text}</span>
              <button className="task-del" onClick={() => onDeleteTask(t.id)} aria-label="Delete task">×</button>
            </div>
          ))}
          {done.map((t) => (
            <div className="task-row done" key={t.id}>
              <input type="checkbox" checked readOnly onChange={() => onToggleTask(t.id, false)} />
              <span className="task-text">{t.text}</span>
              <button className="task-del" onClick={() => onDeleteTask(t.id)} aria-label="Delete task">×</button>
            </div>
          ))}

        </div>
      </div>
    </Card>
  );
}

export function DailyTodos() {
  const { todos, checked, toggle } = useTodos();
  return (
    <Card className="c-todos" icon={<CheckIcon />} title="Daily Todos">
      <div id="daily-todos">
        {todos.map((t) => (
          <label className={`todo-item${checked[t.id] ? ' checked' : ''}`} key={t.id}>
            {/* data-todo-id is not used by the hook, but it is the documented
                identity of each row and what saved state is keyed on — keep it
                in the DOM so the markup contract stays inspectable. */}
            <input
              type="checkbox"
              data-todo-id={t.id}
              checked={Boolean(checked[t.id])}
              onChange={() => toggle(t.id)}
            />
            <span>{t.label}</span>
          </label>
        ))}
      </div>
    </Card>
  );
}
