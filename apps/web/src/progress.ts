// Learner progress in this browser only (localStorage). A missing or blocked
// storage (private window) gives empty progress; the app still works.
import { useCallback, useEffect, useState } from "react";

export interface LessonProgress {
  predicted?: number;
  predictedRight?: boolean;
  tweakDone?: boolean;
  checkRight?: number;
  checkTotal?: number;
  done?: boolean;
}

type Store = Record<string, LessonProgress>;
const KEY = "codeanima.progress.v1";
const EVENT = "codeanima-progress";

function load(): Store {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Store) : {};
  } catch {
    return {};
  }
}

let memory: Store = load();

function save(next: Store) {
  memory = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is blocked: keep the progress for this page only.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useProgress() {
  const [store, setStore] = useState<Store>(memory);
  useEffect(() => {
    const sync = () => setStore(memory);
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  const update = useCallback((id: string, patch: LessonProgress) => {
    save({ ...memory, [id]: { ...memory[id], ...patch } });
  }, []);
  const clear = useCallback(() => save({}), []);
  return { store, update, clear };
}
