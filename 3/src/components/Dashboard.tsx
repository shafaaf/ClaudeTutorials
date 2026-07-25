import { formatShortDate } from '../lib/dates';
import type { AtRiskTask, MemberWorkload, WorkloadTier } from '../lib/analytics';
import type { Project, Task, TeamMember } from '../types';

type Props = {
  workloads: MemberWorkload[];
  atRiskTasks: AtRiskTask[];
  projectsById: Map<string, Project>;
  membersById: Map<string, TeamMember>;
  onUpdateCapacity: (memberId: string, capacity: number) => void;
  onOpenTask: (task: Task) => void;
};

const TIER_LABEL: Record<WorkloadTier, string> = {
  available: 'Available',
  'near-capacity': 'Near capacity',
  overloaded: 'Overloaded',
};

const BASIS_LABEL: Record<AtRiskTask['estimate']['basis'], string> = {
  exact: 'based on similarly-sized past tasks',
  tier: 'based on similar-complexity past tasks',
  fallback: 'estimated — no completed tasks yet to compare against',
};

export function Dashboard({ workloads, atRiskTasks, projectsById, membersById, onUpdateCapacity, onOpenTask }: Props) {
  const overloadedCount = workloads.filter((w) => w.tier === 'overloaded').length;

  return (
    <div className="dashboard">
      <div className="dashboard-summary">
        <div className="summary-stat">
          <span className="summary-value">{workloads.length}</span>
          <span className="summary-label">Team members</span>
        </div>
        <div className="summary-stat">
          <span className={`summary-value${overloadedCount > 0 ? ' summary-value-danger' : ''}`}>
            {overloadedCount}
          </span>
          <span className="summary-label">Overloaded</span>
        </div>
        <div className="summary-stat">
          <span className={`summary-value${atRiskTasks.length > 0 ? ' summary-value-warning' : ''}`}>
            {atRiskTasks.length}
          </span>
          <span className="summary-label">Tasks at risk</span>
        </div>
      </div>

      <section className="dashboard-section">
        <h2>Team workload</h2>
        <p className="dashboard-hint">Open (not-Done) task points assigned, across every project, against each member's capacity.</p>

        {workloads.length === 0 && <p className="dashboard-empty">No team members yet.</p>}

        <ul className="workload-list">
          {workloads.map((w) => (
            <li key={w.member.id} className="workload-row">
              <span className="color-swatch" style={{ backgroundColor: w.member.color }} />
              <span className="workload-name">{w.member.name}</span>

              <div className="workload-bar-track">
                <div
                  className={`workload-bar-fill workload-${w.tier}`}
                  style={{ width: `${Math.min(w.utilization, 1) * 100}%` }}
                />
              </div>

              <span className="workload-points">
                {w.assignedPoints} / {w.capacity} pts &middot; {w.openTaskCount} task{w.openTaskCount === 1 ? '' : 's'}
              </span>

              <span className={`workload-tier-badge workload-${w.tier}`}>{TIER_LABEL[w.tier]}</span>

              <label className="capacity-input">
                Capacity
                <input
                  type="number"
                  min={0}
                  value={w.capacity}
                  onChange={(e) => onUpdateCapacity(w.member.id, Math.max(0, Number(e.target.value)))}
                />
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="dashboard-section">
        <h2>Tasks at risk</h2>
        <p className="dashboard-hint">
          Open tasks whose due date, at the pace similarly-sized tasks have historically taken to finish, looks likely
          to be missed. (Already-overdue tasks are flagged directly on their card instead.)
        </p>

        {atRiskTasks.length === 0 && <p className="dashboard-empty">No tasks currently at risk.</p>}

        <ul className="at-risk-list">
          {atRiskTasks.map(({ task, estimate, expectedCompletionDate, daysOverBudget }) => {
            const assignee = task.assigneeId ? membersById.get(task.assigneeId) : null;
            const project = projectsById.get(task.projectId);
            return (
              <li key={task.id} className="at-risk-row" onClick={() => onOpenTask(task)}>
                <div className="at-risk-main">
                  <span className="at-risk-title">{task.title}</span>
                  <span className="at-risk-meta">
                    {project?.name ?? 'Unknown project'} &middot; {assignee ? assignee.name : 'Unassigned'} &middot;{' '}
                    {task.points} pts
                  </span>
                </div>
                <div className="at-risk-dates">
                  <span>Due {formatShortDate(task.dueDate as string)}</span>
                  <span className="at-risk-overdue">
                    Est. finish {formatShortDate(expectedCompletionDate)} ({daysOverBudget}d late)
                  </span>
                  <span className="at-risk-basis">{BASIS_LABEL[estimate.basis]}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
