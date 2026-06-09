import { create } from 'zustand';
import { useToastStore } from './Toast';

// 成就（隐藏事件 / 终身）store：
//   - 满足条件后调 unlock(id)，已解锁则静默忽略，首次会自动弹 Toast 提示
//   - 跨周目持久化到 localStorage，「重新开始」不清，只有「重置游戏」会清
//   - 后续添加新成就直接往 CATALOG 里加条目即可

const LS_KEY = 'huangquan.achievements';

export type AchievementCategory = 'hidden' | 'ending' | 'collect';

export interface Achievement {
  id: string;
  category: AchievementCategory;
  title: string;
  desc: string;
  titleEn?: string;
  descEn?: string;
}

export interface UnlockedAchievement extends Achievement {
  unlockedAt: number;
}

// 成就总目录：注册在这里，unlock 时按 id 查
export const ACHIEVEMENT_CATALOG: Record<string, Achievement> = {
  find_linwantang: {
    id: 'find_linwantang',
    category: 'hidden',
    title: '找到林晚棠',
    desc: '在古槐树下与亡妻相认，并带她同行。',
    titleEn: 'Found Lin Wantang',
    descEn: 'Recognize your dead wife beneath the ancient locust tree and take her with you.'
  },
  see_wuchang_vision: {
    id: 'see_wuchang_vision',
    category: 'hidden',
    title: '凝视那东西',
    desc: '在旷野深处对无常说出心底最怕的事，亲眼看它在你面前长出来。',
    titleEn: 'Stared at That Thing',
    descEn: 'Tell Wuchang what you fear most in the deep wasteland, and watch it grow before your eyes.'
  },
  got_hairpin: {
    id: 'got_hairpin',
    category: 'hidden',
    title: '从缸底捞起的"汐"',
    desc: '伸手到青灰石缸的黑水底下，捞起一支生锈的发簪。',
    titleEn: 'The "Xi" From the Tank',
    descEn: 'Reach into the black water at the bottom of the blue-grey stone tank and pull up a rusted hairpin.'
  }
  // 后续隐藏事件继续往这里加……
};

interface AchievementStore {
  unlocked: Record<string, UnlockedAchievement>;
  unlock: (id: string) => void;
  isUnlocked: (id: string) => boolean;
  clearLifetime: () => void;
}

function load(): Record<string, UnlockedAchievement> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch { /* ignore */ }
  return {};
}

function persist(s: Record<string, UnlockedAchievement>) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export const useAchievementStore = create<AchievementStore>((set, get) => ({
  unlocked: load(),
  unlock: (id) => {
    if (get().unlocked[id]) return; // 已解锁，静默
    const meta = ACHIEVEMENT_CATALOG[id];
    if (!meta) {
      console.warn(`[achievements] unknown id: ${id}`);
      return;
    }
    const entry: UnlockedAchievement = { ...meta, unlockedAt: Date.now() };
    const next = { ...get().unlocked, [id]: entry };
    set({ unlocked: next });
    persist(next);
    // 弹 Toast 提示
    const label = meta.category === 'hidden' ? '隐藏事件' : '成就';
    useToastStore.getState().push(`${label}：${meta.title} 已解锁`, 'achievement');
  },
  isUnlocked: (id) => !!get().unlocked[id],
  clearLifetime: () => {
    set({ unlocked: {} });
    persist({});
  }
}));
