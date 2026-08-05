import { useEffect, useRef, useState } from 'react';

// Browser speech recognition. Chrome and Edge expose it prefixed; Firefox has
// nothing, so the mic is hidden rather than shown broken.
const SpeechRecognition = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : null;

export default function AddTaskModal({ open, onClose, onAdd }) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  // What was typed before dictation started, so interim results replace only
  // the spoken part instead of overwriting the whole field on every update.
  const baseTextRef = useRef('');

  useEffect(() => {
    if (!open) return undefined;
    setText('');
    setMicError(null);
    const id = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(id);
  }, [open]);

  // Always stop the mic when the dialog goes away — a recogniser left running
  // would keep the browser's recording indicator on with nowhere to put text.
  useEffect(() => () => recognitionRef.current?.stop(), []);
  useEffect(() => { if (!open) stopListening(); }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  function stopListening() {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }

  function toggleDictation() {
    if (listening) return stopListening();
    if (!SpeechRecognition) return;

    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    baseTextRef.current = text ? `${text.trim()} ` : '';

    rec.onresult = (event) => {
      let spoken = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        spoken += event.results[i][0].transcript;
      }
      setText((baseTextRef.current + spoken).slice(0, 300));
    };
    rec.onerror = (event) => {
      setMicError(
        event.error === 'not-allowed'
          ? 'Microphone blocked — allow access in your browser to dictate.'
          : `Dictation stopped (${event.error}).`
      );
      stopListening();
    };
    rec.onend = () => setListening(false);

    try {
      rec.start();
      recognitionRef.current = rec;
      setListening(true);
      setMicError(null);
    } catch {
      setMicError('Could not start dictation.');
    }
  }

  function submit(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    stopListening();
    onAdd(value);
    onClose();
  }

  if (!open) return null;

  return (
    <div className="modal-overlay task-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card task-modal" role="dialog" aria-modal="true" aria-label="Add a task">
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>

        <h3 className="task-modal-title">Add a task</h3>
        <p className="task-modal-hint">
          {SpeechRecognition ? 'Type it, or tap the mic and say it.' : 'Type it below.'}
        </p>

        <form onSubmit={submit}>
          <div className={`task-modal-field${listening ? ' listening' : ''}`}>
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={listening ? 'Listening…' : 'e.g. Call Esna Law about the PR card'}
              maxLength={300}
            />
            {SpeechRecognition && (
              <button
                type="button"
                className={`mic-btn${listening ? ' active' : ''}`}
                onClick={toggleDictation}
                aria-label={listening ? 'Stop dictating' : 'Dictate task'}
                aria-pressed={listening}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0" />
                  <line x1="12" y1="18" x2="12" y2="21" />
                </svg>
              </button>
            )}
          </div>

          {listening && (
            <div className="mic-status">
              <span className="mic-pulse" aria-hidden="true" />
              Listening — tap the mic again when you're done.
            </div>
          )}
          {micError && <div className="mic-status error">{micError}</div>}

          <div className="task-modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!text.trim()}>Add task</button>
          </div>
        </form>
      </div>
    </div>
  );
}
