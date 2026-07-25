import { useEffect, useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { DragEndEvent } from '@dnd-kit/core';
import { AddMemberModal } from './components/AddMemberModal';
import { AddProjectModal } from './components/AddProjectModal';
import { Board } from './components/Board';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Dashboard } from './components/Dashboard';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { TaskFormModal } from './components/TaskFormModal';
import { computeAtRiskTasks, computeMemberWorkloads } from './lib/analytics';
import { nextColor } from './lib/colors';
import { addDaysISO, todayISO } from './lib/dates';
import { computeOrder } from './lib/ordering';
import { createSeedData, restoreMissingPresets } from './lib/seedData';
import { useLocalStorageState } from './lib/storage';
import type {
  AssigneeFilter,
  DueFilter,
  Project,
  PriorityFilter,
  Task,
  TaskStatus,
  TeamMember,
  Theme,
} from './types';
import { DEFAULT_CAPACITY } from './types';

const THEME_ORDER: Theme[] = ['system', 'light', 'dark'];
type View = 'board' | 'dashboard';

type ModalState = { mode: 'closed' } | { mode: 'create'; status: TaskStatus } | { mode: 'edit'; task: Task };

function App() {
  const [seed] = useState(createSeedData);
  const [projects, setProjects] = useLocalStorageState<Project[]>('projects', seed.projects);
  const [members, setMembers] = useLocalStorageState<TeamMember[]>('members', seed.members);
  const [tasks, setTasks] = useLocalStorageState<Task[]>('tasks', seed.tasks);
  const [activeProjectId, setActiveProjectId] = useLocalStorageState<string | null>(
    'activeProjectId',
    seed.projects[0]?.id ?? null
  );

  const [theme, setTheme] = useLocalStorageState<Theme>('theme', 'system');
  const [view, setView] = useState<View>('board');

  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });
  const [showAddProject, setShowAddProject] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clearAll' | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [filterAssigneeId, setFilterAssigneeId] = useState<AssigneeFilter>('all');
  const [filterPriority, setFilterPriority] = useState<PriorityFilter>('all');
  const [filterDue, setFilterDue] = useState<DueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Bring back any built-in demo project/member/task missing from a saved
  // state (e.g. a previous "Clear all"), so the placeholder data is always
  // recoverable on a fresh load, not just via the Reset button.
  useEffect(() => {
    const restored = restoreMissingPresets(projects, members, tasks);
    if (restored.projects.length !== projects.length) setProjects(restored.projects);
    if (!activeProjectId && restored.projects.length > 0) setActiveProjectId(restored.projects[0].id);

    // Backfill `weeklyCapacity` on members saved before that field existed.
    const needsCapacityBackfill = restored.members.some((m) => typeof m.weeklyCapacity !== 'number');
    if (needsCapacityBackfill) {
      setMembers(
        restored.members.map((m) => (typeof m.weeklyCapacity === 'number' ? m : { ...m, weeklyCapacity: DEFAULT_CAPACITY }))
      );
    } else if (restored.members.length !== members.length) {
      setMembers(restored.members);
    }

    // Backfill `points`/`createdAt`/`completedAt` on tasks saved before those
    // fields existed, so older localStorage data doesn't render a blank
    // difficulty pill or break the workload/at-risk calculations.
    const needsTaskBackfill = restored.tasks.some(
      (t) =>
        typeof t.points !== 'number' ||
        typeof t.createdAt !== 'string' ||
        (t.status === 'done' && typeof t.completedAt !== 'string')
    );
    if (needsTaskBackfill) {
      setTasks(
        restored.tasks.map((t) => ({
          ...t,
          points: typeof t.points === 'number' ? t.points : 3,
          createdAt: typeof t.createdAt === 'string' ? t.createdAt : todayISO(),
          completedAt: t.status === 'done' ? (t.completedAt ?? todayISO()) : (t.completedAt ?? null),
        }))
      );
    } else if (restored.tasks.length !== tasks.length) {
      setTasks(restored.tasks);
    }
  }, []);

  // 'system' defers to the `prefers-color-scheme` media query in index.css;
  // an explicit choice is applied via `data-theme`, which takes precedence.
  useEffect(() => {
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  const membersById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const workloads = useMemo(() => computeMemberWorkloads(tasks, members), [tasks, members]);
  const atRiskTasks = useMemo(() => computeAtRiskTasks(tasks, todayISO()), [tasks]);

  const visibleTasks = useMemo(() => {
    const todayStr = todayISO();
    const weekEndISO = addDaysISO(todayStr, 7);
    const query = searchQuery.trim().toLowerCase();

    return tasks.filter((task) => {
      if (task.projectId !== activeProjectId) return false;

      if (filterAssigneeId === 'unassigned' && task.assigneeId !== null) return false;
      if (filterAssigneeId !== 'all' && filterAssigneeId !== 'unassigned' && task.assigneeId !== filterAssigneeId) {
        return false;
      }

      if (filterPriority !== 'all' && task.priority !== filterPriority) return false;

      if (filterDue === 'none' && task.dueDate !== null) return false;
      if (filterDue === 'overdue' && !(task.dueDate && task.dueDate < todayStr)) return false;
      if (filterDue === 'today' && task.dueDate !== todayStr) return false;
      if (filterDue === 'week' && !(task.dueDate && task.dueDate >= todayStr && task.dueDate <= weekEndISO)) {
        return false;
      }

      if (query && !task.title.toLowerCase().includes(query) && !task.description.toLowerCase().includes(query)) {
        return false;
      }

      return true;
    });
  }, [tasks, activeProjectId, filterAssigneeId, filterPriority, filterDue, searchQuery]);

  function handleSaveTask(task: Task) {
    // Keep completedAt consistent with status regardless of where it was set
    // from (create, edit, or drag in handleDragEnd below).
    const normalized: Task = { ...task, completedAt: task.status === 'done' ? (task.completedAt ?? todayISO()) : null };
    setTasks((prev) => {
      const exists = prev.some((t) => t.id === normalized.id);
      return exists ? prev.map((t) => (t.id === normalized.id ? normalized : t)) : [...prev, normalized];
    });
    setModal({ mode: 'closed' });
  }

  function handleDeleteTask(taskId: string) {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setModal({ mode: 'closed' });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const taskId = active.id as string;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const overTask = tasks.find((t) => t.id === over.id);
    const newStatus: TaskStatus = overTask ? overTask.status : (over.id as TaskStatus);

    const columnSiblings = tasks
      .filter((t) => t.projectId === task.projectId && t.status === newStatus && t.id !== taskId)
      .sort((a, b) => a.order - b.order);

    const overIndex = overTask ? columnSiblings.findIndex((t) => t.id === overTask.id) : columnSiblings.length;
    const newOrder = computeOrder(columnSiblings, overIndex === -1 ? columnSiblings.length : overIndex);

    if (task.status === newStatus && task.order === newOrder) return;

    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: newStatus,
              order: newOrder,
              completedAt: newStatus === 'done' ? (t.completedAt ?? todayISO()) : null,
            }
          : t
      )
    );
  }

  function handleCycleTheme() {
    setTheme((prev) => THEME_ORDER[(THEME_ORDER.indexOf(prev) + 1) % THEME_ORDER.length]);
  }

  function handleAddProject(name: string) {
    const id = uuidv4();
    setProjects((prev) => [...prev, { id, name, color: nextColor(prev.length), isPreset: false }]);
    setActiveProjectId(id);
    setShowAddProject(false);
  }

  function handleRemoveProject(id: string) {
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    setTasks((prev) => prev.filter((t) => t.projectId !== id));
    setActiveProjectId((prev) => (prev === id ? (remaining[0]?.id ?? null) : prev));
  }

  function handleAddMember(name: string, weeklyCapacity: number) {
    setMembers((prev) => [...prev, { id: uuidv4(), name, color: nextColor(prev.length), weeklyCapacity, isPreset: false }]);
    setShowAddMember(false);
  }

  function handleUpdateMemberCapacity(memberId: string, weeklyCapacity: number) {
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, weeklyCapacity } : m)));
  }

  function handleRemoveMember(id: string) {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setTasks((prev) => prev.map((t) => (t.assigneeId === id ? { ...t, assigneeId: null } : t)));
    setFilterAssigneeId((prev) => (prev === id ? 'all' : prev));
  }

  function performReset() {
    // First bring back any preset item that's currently missing (e.g. after a
    // prior "Clear all"), then drop everything the user added on top of that.
    const restored = restoreMissingPresets(projects, members, tasks);

    const keptProjects = restored.projects.filter((p) => p.isPreset);
    const keptMembers = restored.members.filter((m) => m.isPreset);
    const keptProjectIds = new Set(keptProjects.map((p) => p.id));
    const keptMemberIds = new Set(keptMembers.map((m) => m.id));

    // A task can't exist without a project, so tasks belonging to a
    // non-preset (user-created) project are dropped along with it.
    const keptTasks = restored.tasks
      .filter((t) => t.isPreset && keptProjectIds.has(t.projectId))
      .map((t) => ({
        ...t,
        assigneeId: t.assigneeId && keptMemberIds.has(t.assigneeId) ? t.assigneeId : null,
      }));

    setProjects(keptProjects);
    setMembers(keptMembers);
    setTasks(keptTasks);
    setActiveProjectId((prev) => (prev && keptProjectIds.has(prev) ? prev : (keptProjects[0]?.id ?? null)));
    setFilterAssigneeId('all');
    setFilterPriority('all');
    setFilterDue('all');
    setSearchQuery('');
    setModal({ mode: 'closed' });
    setConfirmAction(null);
  }

  function performClearAll() {
    setProjects([]);
    setMembers([]);
    setTasks([]);
    setActiveProjectId(null);
    setFilterAssigneeId('all');
    setFilterPriority('all');
    setFilterDue('all');
    setSearchQuery('');
    setModal({ mode: 'closed' });
    setConfirmAction(null);
  }

  return (
    <div className="app">
      <Sidebar
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={(id) => {
          setActiveProjectId(id);
          setView('board');
          setSidebarOpen(false);
        }}
        onAddProject={() => setShowAddProject(true)}
        onRemoveProject={handleRemoveProject}
        members={members}
        filterAssigneeId={filterAssigneeId}
        onFilterAssigneeChange={setFilterAssigneeId}
        onAddMember={() => setShowAddMember(true)}
        onRemoveMember={handleRemoveMember}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="main-column">
        <Header
          projectName={activeProject?.name ?? null}
          theme={theme}
          view={view}
          onChangeView={setView}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          onCycleTheme={handleCycleTheme}
          onAddTask={() => setModal({ mode: 'create', status: 'todo' })}
          onReset={() => setConfirmAction('reset')}
          onClearAll={() => setConfirmAction('clearAll')}
        />

        {view === 'board' && (
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            priorityFilter={filterPriority}
            onPriorityChange={setFilterPriority}
            dueFilter={filterDue}
            onDueChange={setFilterDue}
          />
        )}

        <main className={view === 'board' ? 'board-wrapper' : 'dashboard-wrapper'}>
          {view === 'dashboard' ? (
            <Dashboard
              workloads={workloads}
              atRiskTasks={atRiskTasks}
              projectsById={projectsById}
              membersById={membersById}
              onUpdateCapacity={handleUpdateMemberCapacity}
              onOpenTask={(task) => {
                setActiveProjectId(task.projectId);
                setView('board');
                setModal({ mode: 'edit', task });
              }}
            />
          ) : activeProject ? (
            <Board
              tasks={visibleTasks}
              membersById={membersById}
              onAddTask={(status) => setModal({ mode: 'create', status })}
              onEditTask={(task) => setModal({ mode: 'edit', task })}
              onDragEnd={handleDragEnd}
            />
          ) : (
            <div className="empty-state">
              <p>No projects yet.</p>
              <button type="button" className="primary" onClick={() => setShowAddProject(true)}>
                Create a project
              </button>
            </div>
          )}
        </main>
      </div>

      {modal.mode === 'create' && activeProjectId && (
        <TaskFormModal
          mode="create"
          projectId={activeProjectId}
          members={members}
          defaultStatus={modal.status}
          onSave={handleSaveTask}
          onClose={() => setModal({ mode: 'closed' })}
        />
      )}

      {modal.mode === 'edit' && (
        <TaskFormModal
          mode="edit"
          projectId={modal.task.projectId}
          members={members}
          task={modal.task}
          defaultStatus={modal.task.status}
          onSave={handleSaveTask}
          onDelete={handleDeleteTask}
          onClose={() => setModal({ mode: 'closed' })}
        />
      )}

      {showAddProject && <AddProjectModal onSave={handleAddProject} onClose={() => setShowAddProject(false)} />}

      {showAddMember && <AddMemberModal onSave={handleAddMember} onClose={() => setShowAddMember(false)} />}

      {confirmAction === 'reset' && (
        <ConfirmDialog
          title="Reset to starting data?"
          message="This removes any projects, tasks, and team members you've added, but keeps the original built-in demo data."
          confirmLabel="Reset"
          onConfirm={performReset}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {confirmAction === 'clearAll' && (
        <ConfirmDialog
          title="Clear everything?"
          message="This removes all projects, tasks, and team members. This cannot be undone."
          confirmLabel="Clear all"
          onConfirm={performClearAll}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}

export default App;
