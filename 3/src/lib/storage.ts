import { useEffect, useState } from 'react';

const PREFIX = 'kanban-app:';

function readFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * State backed by localStorage, so it persists across reloads and stays in
 * sync across tabs/windows: other tabs' writes arrive here via the
 * `storage` event (which never fires in the tab that made the write).
 */
export function useLocalStorageState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readFromStorage(key, fallback));

  useEffect(() => {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  }, [key, value]);

  useEffect(() => {
    function handleStorage(e: StorageEvent) {
      if (e.key !== PREFIX + key || e.newValue === null) return;
      setValue(JSON.parse(e.newValue) as T);
    }
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [key]);

  return [value, setValue] as const;
}
