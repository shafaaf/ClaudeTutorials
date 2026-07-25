import type { Theme } from '../types';

const THEME_ORDER: Theme[] = ['system', 'light', 'dark'];
const THEME_ICON: Record<Theme, string> = { system: '🖥️', light: '☀️', dark: '🌙' };
const THEME_LABEL: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };

type View = 'board' | 'dashboard';

type Props = {
  projectName: string | null;
  theme: Theme;
  view: View;
  onChangeView: (view: View) => void;
  onToggleSidebar: () => void;
  onCycleTheme: () => void;
  onAddTask: () => void;
  onReset: () => void;
  onClearAll: () => void;
};

export function Header({
  projectName,
  theme,
  view,
  onChangeView,
  onToggleSidebar,
  onCycleTheme,
  onAddTask,
  onReset,
  onClearAll,
}: Props) {
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];

  return (
    <header className="app-header">
      <div className="header-left">
        <button type="button" className="icon-button sidebar-toggle" onClick={onToggleSidebar} aria-label="Toggle sidebar">
          ☰
        </button>
        <h1>Team Kanban</h1>
        {view === 'board' && projectName && <span className="header-project-name">{projectName}</span>}
      </div>

      <div className="view-tabs">
        <button type="button" className={`view-tab${view === 'board' ? ' active' : ''}`} onClick={() => onChangeView('board')}>
          Board
        </button>
        <button
          type="button"
          className={`view-tab${view === 'dashboard' ? ' active' : ''}`}
          onClick={() => onChangeView('dashboard')}
        >
          Dashboard
        </button>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-button"
          onClick={onCycleTheme}
          aria-label={`Theme: ${THEME_LABEL[theme]} (click for ${THEME_LABEL[nextTheme]})`}
          title={`Theme: ${THEME_LABEL[theme]}`}
        >
          {THEME_ICON[theme]}
        </button>
        <button type="button" onClick={onReset}>
          Reset
        </button>
        <button type="button" className="danger" onClick={onClearAll}>
          Clear all
        </button>
        <button type="button" className="primary" onClick={onAddTask} disabled={!projectName || view !== 'board'}>
          Add task
        </button>
      </div>
    </header>
  );
}
