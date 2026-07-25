import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Header } from './components/Header';
import { CalendarView } from './components/CalendarView';
import { ChoreFormModal } from './components/ChoreFormModal';
import { AddMemberModal } from './components/AddMemberModal';
import { AddCategoryModal } from './components/AddCategoryModal';
import { Sidebar } from './components/Sidebar';
import { nextColor } from './lib/colors';
import { createSeedData } from './lib/seedData';
import type { AssigneeFilter, Category, Chore, CompletionMap, TeamMember } from './types';

type ModalState =
  | { mode: 'closed' }
  | { mode: 'create'; date: string }
  | { mode: 'edit'; chore: Chore; occurrenceDate: string };

function App() {
  const [seed] = useState(createSeedData);
  const [chores, setChores] = useState<Chore[]>(seed.chores);
  const [members, setMembers] = useState<TeamMember[]>(seed.members);
  const [categories, setCategories] = useState<Category[]>(seed.categories);
  const [completions, setCompletions] = useState<CompletionMap>(seed.completions);

  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [filterAssigneeId, setFilterAssigneeId] = useState<AssigneeFilter>('all');
  const [filterCategoryId, setFilterCategoryId] = useState<string | 'all'>('all');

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
    setMembers((prev) => [...prev, { id: uuidv4(), name, color: nextColor(prev.length) }]);
  }

  function handleRemoveMember(id: string) {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setChores((prev) => prev.map((c) => (c.assigneeId === id ? { ...c, assigneeId: null } : c)));
    setFilterAssigneeId((prev) => (prev === id ? 'all' : prev));
  }

  function handleAddCategory(name: string) {
    setCategories((prev) => [...prev, { id: uuidv4(), name, color: nextColor(prev.length) }]);
  }

  function handleRemoveCategory(id: string) {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setChores((prev) => prev.map((c) => (c.categoryId === id ? { ...c, categoryId: null } : c)));
    setFilterCategoryId((prev) => (prev === id ? 'all' : prev));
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
    </div>
  );
}

export default App;
