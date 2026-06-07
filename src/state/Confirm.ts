import { create } from 'zustand';

export interface ConfirmRequest {
  text: string;
  onYes: () => void;
}

interface ConfirmStore {
  pending: ConfirmRequest | null;
  ask: (text: string, onYes: () => void) => void;
  resolve: (yes: boolean) => void;
}

export const useConfirmStore = create<ConfirmStore>((set, get) => ({
  pending: null,
  ask: (text, onYes) => set({ pending: { text, onYes } }),
  resolve: (yes) => {
    const cur = get().pending;
    set({ pending: null });
    if (yes && cur) cur.onYes();
  }
}));
