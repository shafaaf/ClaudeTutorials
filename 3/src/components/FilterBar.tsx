import type { DueFilter, PriorityFilter } from '../types';

type Props = {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  priorityFilter: PriorityFilter;
  onPriorityChange: (value: PriorityFilter) => void;
  dueFilter: DueFilter;
  onDueChange: (value: DueFilter) => void;
};

export function FilterBar({
  searchQuery,
  onSearchChange,
  priorityFilter,
  onPriorityChange,
  dueFilter,
  onDueChange,
}: Props) {
  return (
    <div className="filter-bar">
      <input
        type="search"
        placeholder="Search tasks…"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        className="filter-search"
      />
      <select value={priorityFilter} onChange={(e) => onPriorityChange(e.target.value as PriorityFilter)}>
        <option value="all">All priorities</option>
        <option value="high">High priority</option>
        <option value="medium">Medium priority</option>
        <option value="low">Low priority</option>
      </select>
      <select value={dueFilter} onChange={(e) => onDueChange(e.target.value as DueFilter)}>
        <option value="all">Any due date</option>
        <option value="overdue">Overdue</option>
        <option value="today">Due today</option>
        <option value="week">Due this week</option>
        <option value="none">No due date</option>
      </select>
    </div>
  );
}
