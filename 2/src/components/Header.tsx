type Props = {
  onAddChore: () => void;
  onAddMember: () => void;
  onAddCategory: () => void;
};

export function Header({ onAddChore, onAddMember, onAddCategory }: Props) {
  return (
    <header className="app-header">
      <h1>Office Chores</h1>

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
