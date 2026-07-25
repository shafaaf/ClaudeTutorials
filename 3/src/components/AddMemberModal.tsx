import { useState } from 'react';
import { DEFAULT_CAPACITY } from '../types';

type Props = {
  onSave: (name: string, weeklyCapacity: number) => void;
  onClose: () => void;
};

export function AddMemberModal({ onSave, onClose }: Props) {
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(DEFAULT_CAPACITY);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(name.trim(), capacity);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h2>Add team member</h2>

        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>

        <label>
          Weekly capacity (points)
          <input type="number" min={0} value={capacity} onChange={(e) => setCapacity(Math.max(0, Number(e.target.value)))} />
        </label>

        <div className="modal-actions">
          <div className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
