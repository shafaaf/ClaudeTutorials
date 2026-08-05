import { useEffect } from 'react';
import { Card } from './Cards';

// A single bullet. The headline is all that shows; detail, example and source
// live in the popup — same behaviour as the original page, where sources were
// deliberately kept out of the main list to keep it scannable.
function Point({ point, onOpen }) {
  return (
    <li
      className="digest-point"
      tabIndex={0}
      role="button"
      onClick={() => onOpen(point)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(point);
        }
      }}
    >
      <span className="digest-point-text">{point.text}</span>
    </li>
  );
}

function Status({ section }) {
  if (!section?.updatedAt) return null;
  const when = new Date(section.updatedAt).toLocaleString('en-US', {
    timeZone: 'America/Toronto', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
  return (
    <div className={`card-status${section.stale ? ' stale' : ''}`}>
      {section.stale ? `Could not refresh — showing ${when}` : `Updated ${when}`}
    </div>
  );
}

export function DigestCard({ className, icon, title, section, onOpen, children }) {
  const points = section?.points || [];
  return (
    <Card className={className} icon={icon} title={title} status={<Status section={section} />}>
      {children}
      {points.length === 0 ? (
        <div className="empty-note">Nothing here yet — hit Refresh Stories.</div>
      ) : (
        <ul className="digest-points">
          {points.map((p, i) => <Point key={p.sourceUrl + i} point={p} onOpen={onOpen} />)}
        </ul>
      )}
    </Card>
  );
}

// "Everything Else" holds several topics, each with its own subheading.
export function GroupedDigestCard({ className, icon, title, section, onOpen }) {
  const groups = section?.points || [];
  return (
    <Card className={className} icon={icon} title={title} status={<Status section={section} />}>
      {groups.length === 0 ? (
        <div className="empty-note">Nothing here yet — hit Refresh Stories.</div>
      ) : (
        groups.map((g, gi) => (
          <div key={g.subheading + gi}>
            <div className="digest-subheading">{g.subheading}</div>
            <ul className="digest-points">
              {(g.points || []).map((p, i) => (
                <Point key={p.sourceUrl + i} point={p} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        ))
      )}
    </Card>
  );
}

export function QuoteStrip({ quotes }) {
  if (!quotes?.length) return null;
  return (
    <div className="quote-strip">
      {quotes.map((q) => (
        <span className="quote" key={q.symbol}>
          <span className="quote-sym">{q.symbol}</span>
          <span className="quote-price">
            {q.symbol === 'BTC' ? `$${Math.round(q.price).toLocaleString()}` : `$${q.price}`}
          </span>
          <span className={`quote-chg ${q.changePct >= 0 ? 'up' : 'down'}`}>
            {q.changePct >= 0 ? '+' : ''}{q.changePct}%
          </span>
        </span>
      ))}
    </div>
  );
}

export function DigestModal({ point, onClose }) {
  useEffect(() => {
    if (!point) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [point, onClose]);

  if (!point) return null;

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <div className="modal-body">
          <p><strong>{point.text}</strong></p>
          <p>{point.detail}</p>
          {point.example && <p>{point.example}</p>}
          <div className="detail-sources">
            Source:{' '}
            <a className="src-inline" href={point.sourceUrl} target="_blank" rel="noreferrer">
              {point.sourceName}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
