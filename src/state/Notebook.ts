import { create } from 'zustand';

const LS_KEY = 'huangquan.notebook';

export interface ClueEntry {
  id: string;
  topicId: string;
  topic: string;
  source: string;
  summary: string;
  addedAt: number;
}

interface NotebookState {
  entries: ClueEntry[];
}

export type AddResult = 'new' | 'updated' | 'unchanged';

interface NotebookStore extends NotebookState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  addOrUpdate: (e: Omit<ClueEntry, 'addedAt' | 'id'>) => AddResult;
  clear: () => void;
}

function load(): NotebookState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p?.entries)) return { entries: p.entries };
    }
  } catch { /* ignore */ }
  return { entries: [] };
}

function save(s: NotebookState) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export const useNotebookStore = create<NotebookStore>((set, get) => ({
  ...load(),
  isOpen: false,
  open:   () => set({ isOpen: true }),
  close:  () => set({ isOpen: false }),
  toggle: () => set({ isOpen: !get().isOpen }),
  addOrUpdate: ({ topicId, topic, source, summary }) => {
    const id = `${topicId}@${source}`;
    const cur = get().entries;
    const existing = cur.find(x => x.id === id);
    if (existing && existing.summary === summary) return 'unchanged';
    // 跨话题去重：同一来源已经记过一模一样的摘要（一句话命中了多个话题）→ 不重复记
    if (!existing && cur.some(x => x.source === source && x.summary === summary)) {
      return 'unchanged';
    }
    const next: ClueEntry = { id, topicId, topic, source, summary, addedAt: Date.now() };
    const entries = existing
      ? cur.map(x => x.id === id ? next : x)
      : [...cur, next];
    set({ entries });
    save({ entries });
    return existing ? 'updated' : 'new';
  },
  clear: () => { set({ entries: [] }); save({ entries: [] }); }
}));
