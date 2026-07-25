import type { AssigneeFilter, Category, TeamMember } from '../types';

const UNASSIGNED_COLOR = '#9ca3af';

type Props = {
  members: TeamMember[];
  filterAssigneeId: AssigneeFilter;
  onFilterChange: (value: AssigneeFilter) => void;
  onRemove: (id: string) => void;
  categories: Category[];
  filterCategoryId: string | 'all';
  onCategoryFilterChange: (value: string | 'all') => void;
  onRemoveCategory: (id: string) => void;
};

export function Sidebar({
  members,
  filterAssigneeId,
  onFilterChange,
  onRemove,
  categories,
  filterCategoryId,
  onCategoryFilterChange,
  onRemoveCategory,
}: Props) {
  return (
    <aside className="sidebar">
      <h2>Team members</h2>

      <ul className="sidebar-member-list">
        <li
          className={`sidebar-member-item${filterAssigneeId === 'all' ? ' active' : ''}`}
          onClick={() => onFilterChange('all')}
        >
          <span className="color-swatch sidebar-everyone-dot" />
          Everyone
        </li>

        {members.map((m) => (
          <li
            key={m.id}
            className={`sidebar-member-item${filterAssigneeId === m.id ? ' active' : ''}`}
            onClick={() => onFilterChange(m.id)}
          >
            <span className="color-swatch" style={{ backgroundColor: m.color }} />
            {m.name}
            <button
              type="button"
              className="danger small remove-btn"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(m.id);
              }}
            >
              Remove
            </button>
          </li>
        ))}

        {members.length === 0 && <li className="empty">No team members yet.</li>}

        <li
          className={`sidebar-member-item${filterAssigneeId === 'unassigned' ? ' active' : ''}`}
          onClick={() => onFilterChange('unassigned')}
        >
          <span className="color-swatch" style={{ backgroundColor: UNASSIGNED_COLOR }} />
          Unassigned
        </li>
      </ul>

      <h2>Categories</h2>

      <ul className="sidebar-member-list">
        <li
          className={`sidebar-member-item${filterCategoryId === 'all' ? ' active' : ''}`}
          onClick={() => onCategoryFilterChange('all')}
        >
          <span className="color-swatch sidebar-everyone-dot" />
          All categories
        </li>

        {categories.map((c) => (
          <li
            key={c.id}
            className={`sidebar-member-item${filterCategoryId === c.id ? ' active' : ''}`}
            onClick={() => onCategoryFilterChange(c.id)}
          >
            <span className="color-swatch" style={{ backgroundColor: c.color }} />
            {c.name}
            <button
              type="button"
              className="danger small remove-btn"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveCategory(c.id);
              }}
            >
              Remove
            </button>
          </li>
        ))}

        {categories.length === 0 && <li className="empty">No categories yet.</li>}
      </ul>
    </aside>
  );
}
