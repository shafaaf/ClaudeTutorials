type Props = {
  onAddChore: () => void;
  onAddMember: () => void;
  onAddCategory: () => void;
  onReset: () => void;
  onClearAll: () => void;
};

export function Header({ onAddChore, onAddMember, onAddCategory, onReset, onClearAll }: Props) {
  return (
    <header className="app-header">
      <div className="header-left">
        <h1>Office Chores</h1>
        <button type="button" onClick={onReset}>
          Reset
        </button>
        <button type="button" className="danger" onClick={onClearAll}>
          Clear all
        </button>
      </div>

      <div className="header-actions">
        <button type="button" className="primary" onClick={onAddMember}>
          Add member
        </button>
        <button type="button" className="primary" onClick={onAddCategory}>
          Add category
        </button>
        <button type="button" className="primary" onClick={onAddChore}>
          Add chore
        </button>
      </div>
    </header>
  );
}
