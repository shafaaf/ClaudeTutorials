import type { AssigneeFilter, Project, TeamMember } from '../types';

const UNASSIGNED_COLOR = '#9ca3af';

type Props = {
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProject: () => void;
  onRemoveProject: (id: string) => void;
  members: TeamMember[];
  filterAssigneeId: AssigneeFilter;
  onFilterAssigneeChange: (value: AssigneeFilter) => void;
  onAddMember: () => void;
  onRemoveMember: (id: string) => void;
  isOpen: boolean;
  onClose: () => void;
};

export function Sidebar({
  projects,
  activeProjectId,
  onSelectProject,
  onAddProject,
  onRemoveProject,
  members,
  filterAssigneeId,
  onFilterAssigneeChange,
  onAddMember,
  onRemoveMember,
  isOpen,
  onClose,
}: Props) {
  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}
      <aside className={`sidebar${isOpen ? ' open' : ''}`}>
        <div className="sidebar-section-header">
          <h2>Projects</h2>
          <button type="button" className="icon-button" onClick={onAddProject} aria-label="Add project">
            +
          </button>
        </div>
        <ul className="sidebar-list">
          {projects.map((p) => (
            <li
              key={p.id}
              className={`sidebar-item${activeProjectId === p.id ? ' active' : ''}`}
              onClick={() => onSelectProject(p.id)}
            >
              <span className="color-swatch" style={{ backgroundColor: p.color }} />
              {p.name}
              <button
                type="button"
                className="danger small remove-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveProject(p.id);
                }}
              >
                Remove
              </button>
            </li>
          ))}
          {projects.length === 0 && <li className="empty">No projects yet.</li>}
        </ul>

        <div className="sidebar-section-header">
          <h2>Team members</h2>
          <button type="button" className="icon-button" onClick={onAddMember} aria-label="Add team member">
            +
          </button>
        </div>
        <ul className="sidebar-list">
          <li
            className={`sidebar-item${filterAssigneeId === 'all' ? ' active' : ''}`}
            onClick={() => onFilterAssigneeChange('all')}
          >
            <span className="color-swatch sidebar-everyone-dot" />
            Everyone
          </li>

          {members.map((m) => (
            <li
              key={m.id}
              className={`sidebar-item${filterAssigneeId === m.id ? ' active' : ''}`}
              onClick={() => onFilterAssigneeChange(m.id)}
            >
              <span className="color-swatch" style={{ backgroundColor: m.color }} />
              {m.name}
              <button
                type="button"
                className="danger small remove-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveMember(m.id);
                }}
              >
                Remove
              </button>
            </li>
          ))}

          {members.length === 0 && <li className="empty">No team members yet.</li>}

          <li
            className={`sidebar-item${filterAssigneeId === 'unassigned' ? ' active' : ''}`}
            onClick={() => onFilterAssigneeChange('unassigned')}
          >
            <span className="color-swatch" style={{ backgroundColor: UNASSIGNED_COLOR }} />
            Unassigned
          </li>
        </ul>
      </aside>
    </>
  );
}
