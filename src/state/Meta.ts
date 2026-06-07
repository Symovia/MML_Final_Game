import { create } from 'zustand';

// 跨周目"元数据"：
//   - achievedEndings：终身达成过的结局，用于流程图永久点亮 + NPC 似曾相识
//   - reduceHorror：减少恐怖元素偏好（暂不接入任何逻辑，预留）
// "重新开始"不清这些；只有"重置游戏"才清 achievedEndings。reduceHorror 始终保留。

const LS_KEY = 'huangquan.meta';

interface MetaState {
  achievedEndings: string[];
  visitedNodes: string[];   // 历史走过的分支图节点 id（跨周目累积）
  reduceHorror: boolean;
}

interface MetaStore extends MetaState {
  markEnding: (id: string) => void;
  markNodesVisited: (ids: string[]) => void;
  setReduceHorror: (v: boolean) => void;
  clearLifetime: () => void;   // 重置游戏：清掉 achievedEndings + visitedNodes
}

function load(): MetaState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        achievedEndings: Array.isArray(p.achievedEndings) ? p.achievedEndings : [],
        visitedNodes:    Array.isArray(p.visitedNodes)    ? p.visitedNodes    : [],
        reduceHorror: !!p.reduceHorror
      };
    }
  } catch { /* ignore */ }
  return { achievedEndings: [], visitedNodes: [], reduceHorror: false };
}

function save(s: MetaState) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export const useMetaStore = create<MetaStore>((set, get) => ({
  ...load(),
  markEnding: (id) => set(s => {
    if (s.achievedEndings.includes(id)) return s;
    const next = { ...s, achievedEndings: [...s.achievedEndings, id] };
    save(next); return next;
  }),
  markNodesVisited: (ids) => set(s => {
    const have = new Set(s.visitedNodes);
    let added = false;
    for (const id of ids) if (!have.has(id)) { have.add(id); added = true; }
    if (!added) return s;   // 没有新增就不重写 localStorage
    const next = { ...s, visitedNodes: [...have] };
    save(next); return next;
  }),
  setReduceHorror: (v) => set(s => {
    const next = { ...s, reduceHorror: v };
    save(next); return next;
  }),
  clearLifetime: () => set(s => {
    const next = { ...s, achievedEndings: [], visitedNodes: [] };
    save(next); return next;
  })
}));
