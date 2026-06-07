import { create } from 'zustand';
import { type LocationId, STARTING_LOCATION } from '@/world/locations';
import { ITEMS, type ItemId } from '@/world/items';

const LS_KEY = 'huangquan.game';
const PROLOGUE_SS_KEY = 'huangquan.prologueShown'; // sessionStorage：会话内不重复，新开 URL/标签会重放
const CLOCK_SS_KEY = 'huangquan.clockStartedAt';   // sessionStorage：会话级，关机/新会话即清，避免旧时间戳一进游戏就被判超时

// 时钟超时阈值（与 App.tsx 的 TIMEOUT_MS 对齐）。如果残留时间戳已经过期，
// load() 时直接清掉它和 prologueShown，避免玩家"打开就秒结局"。
const STALE_CLOCK_MS = 30 * 60 * 1000;

export interface GameState {
  currentLocation: LocationId;
  inventory: ItemId[];
  flags: Record<string, boolean | string | number>;
  observed: Partial<Record<LocationId, number>>; // 每个地点观察次数
  visited: Partial<Record<LocationId, true>>;    // 是否进入过
  activeNpcId: string | null;                    // 当前正在对话的 npcId（null = LocationView）
  knownEntities: Record<string, true>;            // 玩家已得知姓名/称号的 entity id
  prologueShown: boolean;                         // 本轮序章是否已放过（新一轮 reset 归 false）
  clockStartedAt: number | null;                  // 时钟启动的真实时刻 ms（null = 还没启动）
}

interface GameStore extends GameState {
  go: (loc: LocationId) => void;
  observe: () => void;
  setFlag: (k: string, v: boolean | string | number) => void;
  pickUp: (id: ItemId) => void;
  drop: (id: ItemId) => void;
  hasItem: (id: ItemId) => boolean;
  enterDialogue: (npcId: string) => void;
  leaveDialogue: () => void;
  markKnown: (entityId: string) => void;
  markPrologueShown: () => void;
  startClock: () => void;
  reset: () => void;
}

const INITIAL: GameState = {
  currentLocation: STARTING_LOCATION,
  inventory: ['notebook'],   // 主角开局自带笔记本
  flags: {},
  observed: {},
  visited: { [STARTING_LOCATION]: true } as any,
  activeNpcId: null,
  knownEntities: {},
  prologueShown: false,
  clockStartedAt: null
};

function load(): GameState {
  let saved: Partial<GameState> = {};
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) saved = JSON.parse(raw);
  } catch { /* ignore */ }
  // 防御性清理：旧 localStorage 可能有不再存在的物品 ID，过滤掉
  if (Array.isArray(saved.inventory)) {
    saved.inventory = saved.inventory.filter((id: string) => id in ITEMS) as ItemId[];
  }
  let prologueShown = false;
  try { prologueShown = sessionStorage.getItem(PROLOGUE_SS_KEY) === '1'; } catch { /* ignore */ }
  // 时钟起点也走 sessionStorage：新会话（关机重开）一定是 null，watcher 不会用旧时间戳误判超时
  let clockStartedAt: number | null = null;
  try {
    const c = sessionStorage.getItem(CLOCK_SS_KEY);
    clockStartedAt = c ? Number(c) : null;
  } catch { /* ignore */ }
  // 检测 A：陈旧时间戳——同标签页停留过久（>30 分钟）再刷新会让 watcher 一进来就判超时。
  // 一旦发现 clockStartedAt 已经过期，就清掉它和 prologueShown，让玩家重新过序章，
  // 同时把可能误置的结局/哨兵 flag 也清干净，避免一刷新直接 ending one。
  const clockStale = !!clockStartedAt && Date.now() - clockStartedAt >= STALE_CLOCK_MS;

  // 检测 B：上轮结局残留——sessionStorage 空（新打开/重启浏览器），但 localStorage 里还有
  // 任意 ending flag → 上轮玩家通关后没点"重新开始"就关掉了标签/bat。这一次启动
  // 应当回到序章而不是把人丢回结局界面。
  const isFreshSession = !prologueShown && !clockStartedAt;
  const hasStaleEnding = !!saved.flags && (
    !!saved.flags.ending_one || !!saved.flags.ending_two || !!saved.flags.ending_three ||
    !!saved.flags.ending_four || !!saved.flags.ending_five || !!saved.flags.ending_six
  );
  const endingResidual = isFreshSession && hasStaleEnding;

  if (clockStale || endingResidual) {
    clockStartedAt = null;
    prologueShown = false;
    try { sessionStorage.removeItem(CLOCK_SS_KEY); } catch { /* ignore */ }
    try { sessionStorage.removeItem(PROLOGUE_SS_KEY); } catch { /* ignore */ }
    if (saved.flags) {
      const f = { ...saved.flags };
      delete f.forced_by_sentry;
      delete f.ending_one; delete f.ending_two; delete f.ending_three;
      delete f.ending_four; delete f.ending_five; delete f.ending_six;
      saved.flags = f;
    }
    // 残留结局清理时顺便把本轮其它状态也归零（等价于一次"开始新一轮"）
    if (endingResidual) {
      saved.flags = {};
      saved.knownEntities = {};
      saved.visited = { [STARTING_LOCATION]: true } as any;
      saved.observed = {};
      saved.activeNpcId = null;
      saved.inventory = ['notebook'];
      saved.currentLocation = STARTING_LOCATION;
    }
  }
  const merged = { ...INITIAL, ...saved, prologueShown, clockStartedAt };
  // 迁移：旧 localStorage 没有 notebook，补上（笔记本是开局自带）
  if (Array.isArray(merged.inventory) && !merged.inventory.includes('notebook')) {
    merged.inventory = ['notebook', ...merged.inventory];
  }
  return merged;
}
function save(s: GameState) {
  try {
    // prologueShown / clockStartedAt 都不进 localStorage（走 sessionStorage）
    const { prologueShown: _p, clockStartedAt: _c, ...rest } = s;
    localStorage.setItem(LS_KEY, JSON.stringify(rest));
  } catch { /* ignore */ }
}

export const useGameStore = create<GameStore>((set, get) => ({
  ...load(),
  go: (loc) => set(s => {
    const next = { ...s, currentLocation: loc, visited: { ...s.visited, [loc]: true as const }, activeNpcId: null };
    save(next);
    return next;
  }),
  observe: () => set(s => {
    const cur = s.currentLocation;
    const count = (s.observed[cur] ?? 0) + 1;
    const observed = { ...s.observed, [cur]: count };
    const flags = { ...s.flags };
    // 主路第一次观察 → 听说古槐
    if (cur === 'main_road' && count >= 1) flags.heard_about_tree = true;
    // 古槐二次观察 → 妻子可见（entities.ts 直接读 observed，flag 仅作 fallback/调试）
    if (cur === 'ancient_tree' && count >= 2) flags.linwantang_revealed = true;
    const next = { ...s, observed, flags };
    save(next); return next;
  }),
  setFlag: (k, v) => set(s => { const next = { ...s, flags: { ...s.flags, [k]: v } }; save(next); return next; }),
  pickUp: (id) => set(s => {
    if (s.inventory.includes(id)) return s;
    const next = { ...s, inventory: [...s.inventory, id] }; save(next); return next;
  }),
  drop: (id) => set(s => {
    const next = { ...s, inventory: s.inventory.filter(x => x !== id) }; save(next); return next;
  }),
  hasItem: (id) => get().inventory.includes(id),
  enterDialogue: (npcId) => set(s => { const next = { ...s, activeNpcId: npcId }; save(next); return next; }),
  leaveDialogue: () => set(s => { const next = { ...s, activeNpcId: null }; save(next); return next; }),
  markKnown: (entityId) => set(s => {
    if (s.knownEntities[entityId]) return s;
    const next = { ...s, knownEntities: { ...s.knownEntities, [entityId]: true as const } };
    save(next); return next;
  }),
  markPrologueShown: () => set(s => {
    if (s.prologueShown) return s;
    try { sessionStorage.setItem(PROLOGUE_SS_KEY, '1'); } catch { /* ignore */ }
    const next = { ...s, prologueShown: true };
    save(next); return next;
  }),
  // 走完序章 = 进入游戏 = 计时起点。**总是**用当前时刻覆盖，
  // 否则旧会话残留的 clockStartedAt 会让超时 watcher 一进游戏就判超时跳结局。
  // 同会话刷新时序章不重播 → startClock 不会被调用 → 时间戳自然保留，时钟继续走。
  startClock: () => set(s => {
    const now = Date.now();
    try { sessionStorage.setItem(CLOCK_SS_KEY, String(now)); } catch { /* ignore */ }
    const next = { ...s, clockStartedAt: now };
    save(next); return next;
  }),
  reset: () => {
    try { sessionStorage.removeItem(PROLOGUE_SS_KEY); } catch { /* ignore */ }
    try { sessionStorage.removeItem(CLOCK_SS_KEY); } catch { /* ignore */ }
    save(INITIAL); set(INITIAL);
  }
}));
