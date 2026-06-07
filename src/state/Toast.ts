import { create } from 'zustand';

export interface ToastMsg {
  id: number;
  text: string;
  variant?: 'clue' | 'item' | 'system' | 'achievement';
}

interface ToastStore {
  queue: ToastMsg[];
  push: (text: string, variant?: ToastMsg['variant']) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToastStore = create<ToastStore>((set, get) => ({
  queue: [],
  push: (text, variant = 'system') => {
    const id = nextId++;
    set({ queue: [...get().queue, { id, text, variant }] });
    setTimeout(() => get().dismiss(id), 2800);
  },
  dismiss: (id) => set({ queue: get().queue.filter(t => t.id !== id) })
}));
