import { useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Header } from './components/Header';
import { CalendarView } from './components/CalendarView';
import { ChoreFormModal } from './components/ChoreFormModal';
import { AddMemberModal } from './components/AddMemberModal';
import { AddCategoryModal } from './components/AddCategoryModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Sidebar } from './components/Sidebar';
import { nextColor } from './lib/colors';
import { createSeedData, restoreMissingPresets } from './lib/seedData';
import { useLocalStorageState } from './lib/storage';
import type { AssigneeFilter, Category, Chore, CompletionMap, TeamMember } from './types';

type ModalState =
  | { mode: 'closed' }
  | { mode: 'create'; date: string }
  | { mode: 'edit'; chore: Chore; occurrenceDate: string };

function App() {
  const [seed] = useState(createSeedData);
  const [chores, setChores] = useLocalStorageState<Chore[]>('chores', seed.chores);
  const [members, setMembers] = useLocalStorageState<TeamMember[]>('members', seed.members);
  const [categories, setCategories] = useLocalStorageState<Category[]>('categories', seed.categories);
  const [completions, setCompletions] = useLocalStorageState<CompletionMap>('completions', seed.completions);

  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clearAll' | null>(null);
  const [filterAssigneeId, setFilterAssigneeId] = useState<AssigneeFilter>('all');
  const [filterCategoryId, setFilterCategoryId] = useState<string | 'all'>('all');

  // Bring back any built-in demo member/category/chore missing from a saved state
  // (e.g. a previous "Clear all"), so the placeholder data is always recoverable
  // on a fresh load, not just via the Reset button.
  useEffect(() => {
    const restored = restoreMissingPresets(members, categories, chores, completions);
    if (restored.members.length !== members.length) setMembers(restored.members);
    if (restored.categories.length !== categories.length) setCategories(restored.categories);
    if (restored.chores.length !== chores.length) setChores(restored.chores);
    if (restored.completions !== completions) setCompletions(restored.completions);
  }, []);

  function handleSaveChore(chore: Chore) {
    setChores((prev) => {
      const exists = prev.some((c) => c.id === chore.id);
      return exists ? prev.map((c) => (c.id === chore.id ? chore : c)) : [...prev, chore];
    });
    setModal({ mode: 'closed' });
  }

  function handleDeleteChore(choreId: string) {
    setChores((prev) => prev.filter((c) => c.id !== choreId));
    setCompletions((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`${choreId}::`)) delete next[key];
      }
      return next;
    });
    setModal({ mode: 'closed' });
  }

  function handleToggleComplete(choreId: string, occurrenceDate: string) {
    const key = `${choreId}::${occurrenceDate}`;
    setCompletions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleRescheduleChore(choreId: string, newDateISO: string) {
    setChores((prev) => prev.map((c) => (c.id === choreId ? { ...c, startDate: newDateISO } : c)));
  }

  function handleAddMember(name: string) {
    setMembers((prev) => [...prev, { id: uuidv4(), name, color: nextColor(prev.length), isPreset: false }]);
  }

  function handleRemoveMember(id: string) {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setChores((prev) => prev.map((c) => (c.assigneeId === id ? { ...c, assigneeId: null } : c)));
    setFilterAssigneeId((prev) => (prev === id ? 'all' : prev));
  }

  function handleAddCategory(name: string) {
    setCategories((prev) => [...prev, { id: uuidv4(), name, color: nextColor(prev.length), isPreset: false }]);
  }

  function handleRemoveCategory(id: string) {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setChores((prev) => prev.map((c) => (c.categoryId === id ? { ...c, categoryId: null } : c)));
    setFilterCategoryId((prev) => (prev === id ? 'all' : prev));
  }

  function performReset() {
    // First bring back any preset item that's currently missing (e.g. after a
    // prior "Clear all"), then drop everything the user added on top of that.
    const restored = restoreMissingPresets(members, categories, chores, completions);

    const keptMembers = restored.members.filter((m) => m.isPreset);
    const keptCategories = restored.categories.filter((c) => c.isPreset);
    const keptMemberIds = new Set(keptMembers.map((m) => m.id));
    const keptCategoryIds = new Set(keptCategories.map((c) => c.id));

    const keptChores = restored.chores
      .filter((c) => c.isPreset)
      .map((c) => ({
        ...c,
        assigneeId: c.assigneeId && keptMemberIds.has(c.assigneeId) ? c.assigneeId : null,
        categoryId: c.categoryId && keptCategoryIds.has(c.categoryId) ? c.categoryId : null,
      }));
    const keptChoreIds = new Set(keptChores.map((c) => c.id));

    const keptCompletions: CompletionMap = {};
    for (const key of Object.keys(restored.completions)) {
      if (keptChoreIds.has(key.split('::')[0])) keptCompletions[key] = restored.completions[key];
    }

    setMembers(keptMembers);
    setCategories(keptCategories);
    setChores(keptChores);
    setCompletions(keptCompletions);
    setFilterAssigneeId('all');
    setFilterCategoryId('all');
    setModal({ mode: 'closed' });
    setConfirmAction(null);
  }

  function performClearAll() {
    setChores([]);
    setMembers([]);
    setCategories([]);
    setCompletions({});
    setFilterAssigneeId('all');
    setFilterCategoryId('all');
    setModal({ mode: 'closed' });
    setConfirmAction(null);
  }

  const editingCompleted =
    modal.mode === 'edit' ? !!completions[`${modal.chore.id}::${modal.occurrenceDate}`] : false;

  return (
    <div className="app">
      <Sidebar
        members={members}
        filterAssigneeId={filterAssigneeId}
        onFilterChange={setFilterAssigneeId}
        onRemove={handleRemoveMember}
        categories={categories}
        filterCategoryId={filterCategoryId}
        onCategoryFilterChange={setFilterCategoryId}
        onRemoveCategory={handleRemoveCategory}
      />

      <div className="main-column">
        <Header
          onAddChore={() => setModal({ mode: 'create', date: new Date().toISOString().slice(0, 10) })}
          onAddMember={() => setShowAddMember(true)}
          onAddCategory={() => setShowAddCategory(true)}
          onReset={() => setConfirmAction('reset')}
          onClearAll={() => setConfirmAction('clearAll')}
        />

        <main className="calendar-wrapper">
          <CalendarView
            chores={chores}
            members={members}
            completions={completions}
            filterAssigneeId={filterAssigneeId}
            filterCategoryId={filterCategoryId}
            onDateClick={(date) => setModal({ mode: 'create', date })}
            onOccurrenceClick={(choreId, occurrenceDate) => {
              const chore = chores.find((c) => c.id === choreId);
              if (chore) setModal({ mode: 'edit', chore, occurrenceDate });
            }}
            onRescheduleChore={handleRescheduleChore}
          />
        </main>
      </div>

      {modal.mode === 'create' && (
        <ChoreFormModal
          mode="create"
          members={members}
          categories={categories}
          defaultDate={modal.date}
          onSave={handleSaveChore}
          onClose={() => setModal({ mode: 'closed' })}
        />
      )}

      {modal.mode === 'edit' && (
        <ChoreFormModal
          mode="edit"
          members={members}
          categories={categories}
          chore={modal.chore}
          occurrenceDate={modal.occurrenceDate}
          completed={editingCompleted}
          onSave={handleSaveChore}
          onDelete={handleDeleteChore}
          onToggleComplete={handleToggleComplete}
          onClose={() => setModal({ mode: 'closed' })}
        />
      )}

      {showAddMember && (
        <AddMemberModal
          onSave={(name) => {
            handleAddMember(name);
            setShowAddMember(false);
          }}
          onClose={() => setShowAddMember(false)}
        />
      )}

      {showAddCategory && (
        <AddCategoryModal
          onSave={(name) => {
            handleAddCategory(name);
            setShowAddCategory(false);
          }}
          onClose={() => setShowAddCategory(false)}
        />
      )}

      {confirmAction === 'reset' && (
        <ConfirmDialog
          title="Reset to starting data?"
          message="This removes any chores, team members, and categories you've added, but keeps the original built-in demo data."
          confirmLabel="Reset"
          onConfirm={performReset}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {confirmAction === 'clearAll' && (
        <ConfirmDialog
          title="Clear everything?"
          message="This removes all chores, team members, and categories. This cannot be undone."
          confirmLabel="Clear all"
          onConfirm={performClearAll}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}

export default App;
