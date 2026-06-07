import React, { useEffect, useState } from 'react';
import { LocationView } from './LocationView';
import { AuthorPanel } from './AuthorPanel';
import { Prologue } from './Prologue';
import { Clock } from './Clock';
import { ToastHost } from './Toast';
import { NotebookPanel } from './NotebookPanel';
import { EndingScreen, ENDINGS, SENTRY_PRELUDE_SOLO, SENTRY_PRELUDE_WITH_WIFE, ENDING_FOUR_HAIRPIN } from './EndingScreen';
import { BRANCH_NODES } from './BranchGraph';
import { ConfirmDialog } from './ConfirmDialog';
import { SettingsPanel } from './SettingsPanel';
import { invalidatePersonaCache } from '@/llm/DialogueEngine';
import { invalidateWorldCache } from '@/llm/SystemPromptBuilder';
import { useEchoStore } from '@/state/WorldEcho';
import { usePersonaStore } from '@/state/PersonaState';
import { useSettingsStore } from '@/state/Settings';
import { useGameStore } from '@/state/Game';
import { useNotebookStore } from '@/state/Notebook';
import { useMetaStore } from '@/state/Meta';
import { useAchievementStore } from '@/state/Achievements';
import { cueForGame, playBgmCue, stopBgm } from '@/llm/BgmClient';
import { LOCATIONS } from '@/world/locations';
import { STRINGS } from '@/i18n/strings';
import { ITEMS, type ItemId } from '@/world/items';

import { bridge } from '@/lib/bridge';

export const App: React.FC = () => {
  const [authorOpen, setAuthorOpen] = useState(false);
  const [authorMode, setAuthorMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inspectedItem, setInspectedItem] = useState<ItemId | null>(null);
  const markEnding = useMetaStore(s => s.markEnding);
  const markNodesVisited = useMetaStore(s => s.markNodesVisited);
  const clearLifetime = useMetaStore(s => s.clearLifetime);
  const clearAchievements = useAchievementStore(s => s.clearLifetime);
  const loadEcho = useEchoStore(s => s.load);
  const bumpRun = useEchoStore(s => s.bumpRun);
  const clearEchoes = useEchoStore(s => s.clearEchoes);
  const persistEcho = useEchoStore(s => s.persist);
  const resetPersonas = usePersonaStore(s => s.resetAll);
  const resetGame = useGameStore(s => s.reset);
  const cur = useGameStore(s => s.currentLocation);
  const visited = useGameStore(s => s.visited);
  const activeNpcId = useGameStore(s => s.activeNpcId);
  const prologueShown = useGameStore(s => s.prologueShown);
  const markPrologueShown = useGameStore(s => s.markPrologueShown);
  const startClock = useGameStore(s => s.startClock);
  const wifeInParty = useGameStore(s => !!s.flags.wifeInParty);
  const clockStartedAt = useGameStore(s => s.clockStartedAt);
  const setFlag = useGameStore(s => s.setFlag);
  const forcedBySentry = useGameStore(s => !!s.flags.forced_by_sentry);
  // 6 个结局：哪个 flag 为 true 就显示对应结局
  const activeEnding = useGameStore(s => {
    if (s.flags.ending_one)   return 'one';
    if (s.flags.ending_two)   return 'two';
    if (s.flags.ending_three) return 'three';
    if (s.flags.ending_four)  return 'four';
    if (s.flags.ending_five)  return 'five';
    if (s.flags.ending_six)   return 'six';
    return null;
  });

  // 时间到 12:00 强制结局：每秒检查一次，没结局且时间到 → 哨兵抓走
  useEffect(() => {
    if (!clockStartedAt) return;
    if (activeEnding) return; // 已有结局，不再检查
    const TIMEOUT_MS = 30 * 60 * 1000; // 11:30 → 12:00 = 30 分钟（测试期）
    const id = setInterval(() => {
      const elapsed = Date.now() - clockStartedAt;
      if (elapsed >= TIMEOUT_MS) {
        const cur = useGameStore.getState();
        // 双重确认：可能在 setInterval 触发瞬间玩家刚好选了结局
        if (cur.flags.ending_one || cur.flags.ending_two || cur.flags.ending_three ||
            cur.flags.ending_four || cur.flags.ending_five || cur.flags.ending_six) return;
        setFlag('forced_by_sentry', true);
        setFlag(cur.flags.wifeInParty ? 'ending_two' : 'ending_one', true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [clockStartedAt, activeEnding, setFlag]);

  // 达成结局 → 记进终身 Meta（结局 + 本局走过的所有节点）
  // 这是流程图永久点亮 + NPC 似曾相识 + 跨周目"过去走过"渐变的依据
  useEffect(() => {
    if (!activeEnding) return;
    markEnding(activeEnding);
    const s = useGameStore.getState();
    const visitedIds = BRANCH_NODES.filter(n => n.visited(s)).map(n => n.id);
    markNodesVisited(visitedIds);
  }, [activeEnding, markEnding, markNodesVisited]);

  // 用 store getState 读最新 flags，避免渲染时 wifeInParty / smuggler_remembered 闭包陈旧
  const smugglerRemembered = useGameStore(s => !!s.flags.smuggler_remembered);

  // 渲染时按 flag 选具体的结局文本：
  //   1. 哨兵强制结局 1/2 → 前置哨兵 cutscene
  //   2. 结局 4 + smuggler_remembered（交发簪触发）→ 用发簪变体
  const finalEndingData = activeEnding ? (() => {
    let base = ENDINGS[activeEnding];
    if (activeEnding === 'four' && smugglerRemembered) {
      base = ENDING_FOUR_HAIRPIN;
    }
    if (forcedBySentry && (activeEnding === 'one' || activeEnding === 'two')) {
      const prelude = wifeInParty ? SENTRY_PRELUDE_WITH_WIFE : SENTRY_PRELUDE_SOLO;
      return { ...base, paragraphs: [...prelude, ...base.paragraphs] };
    }
    return base;
  })() : null;
  const inventory = useGameStore(s => s.inventory);
  const clearNotebook = useNotebookStore(s => s.clear);
  const notebookEntries = useNotebookStore(s => s.entries);
  const notebookOpen = useNotebookStore(s => s.isOpen);
  const openNotebook = useNotebookStore(s => s.open);
  const closeNotebook = useNotebookStore(s => s.close);
  const locale = useSettingsStore(s => s.locale);
  const bgmEnabled = useSettingsStore(s => s.bgmEnabled);
  const bgmEndpoint = useSettingsStore(s => s.bgmEndpoint);
  const S = STRINGS[locale];

  useEffect(() => {
    (async () => {
      await loadEcho();
      bumpRun();
      await persistEcho();
      setAuthorMode(await bridge.authorMode());
      try {
        const res = await bridge.listModels();
        if (Array.isArray(res) && res.length > 0) {
          const stored = useSettingsStore.getState().selectedModel;
          if (!res.find((m: any) => m.name === stored)) {
            const sorted = [...res].sort((a: any, b: any) => (b.size ?? 0) - (a.size ?? 0));
            useSettingsStore.getState().setModel(sorted[0].name);
          }
        }
      } catch { /* ollama not ready */ }
    })();
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        setAuthorOpen(o => !o);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  useEffect(() => {
    if (!prologueShown || !bgmEnabled) {
      stopBgm();
      return;
    }
    const cue = cueForGame(cur, wifeInParty, activeEnding);
    void playBgmCue(cue);
  }, [prologueShown, bgmEnabled, bgmEndpoint, cur, wifeInParty, activeEnding]);

  // 重新开始（软重启）：进度清空，但 NPC 跨周目记忆（echo）和终身达成结局（meta）保留。
  // 不再 clearEchoes —— 玩家说过的话（刻字/八卦）留着，NPC 下一世会有"似曾相识"。
  const newRun = async () => {
    invalidateWorldCache();
    invalidatePersonaCache();
    resetPersonas();
    resetGame();
    clearNotebook();
    bumpRun();
    await persistEcho();
  };

  // 重置游戏（硬重置）：在软重启基础上，额外让 NPC 彻底失忆、流程图清零。
  const hardReset = async () => {
    invalidateWorldCache();
    invalidatePersonaCache();
    resetPersonas();
    resetGame();
    clearNotebook();
    clearEchoes();     // 跨周目回响清空 → NPC 正式失忆
    clearLifetime();   // 终身达成结局 + 历史走过节点全清 → 流程图刷新
    clearAchievements(); // 隐藏事件 / 成就也清
    bumpRun();
    await persistEcho();
    setSettingsOpen(false);
  };

  return (
    <div style={{ display: 'flex', height: '100vh' }}>
      <aside className="sidebar">
        <h1 className="sidebar-title">{S.appTitle}</h1>
        <p className="sidebar-subtitle">{S.appSubtitle}</p>

        <div style={{ marginTop: 16, marginBottom: 8, fontSize: 12, opacity: 0.5, letterSpacing: 2 }}>当前位置</div>
        <div style={{ fontSize: 15, color: '#d8d4c8', marginBottom: 4 }}>{LOCATIONS[cur].title}</div>
        <div style={{ fontSize: 12, opacity: 0.55, marginBottom: 16 }}>{LOCATIONS[cur].zone}</div>

        <div style={{ fontSize: 12, opacity: 0.5, letterSpacing: 2, marginBottom: 6 }}>足迹</div>
        {(Object.keys(LOCATIONS) as Array<keyof typeof LOCATIONS>).map(id => (
          <div key={id} style={{
            fontSize: 12,
            opacity: visited[id] ? (id === cur ? 1 : 0.55) : 0.2,
            color: id === cur ? '#d8b466' : '#d8d4c8',
            padding: '2px 0'
          }}>
            {visited[id] ? (id === cur ? '◆ ' : '· ') : '○ '}{LOCATIONS[id].title}
          </div>
        ))}

        {wifeInParty && (
          <>
            <div style={{ fontSize: 12, opacity: 0.5, letterSpacing: 2, marginTop: 18, marginBottom: 6 }}>同行</div>
            <div style={{ fontSize: 13, color: '#b04a3c', padding: '4px 4px 0', letterSpacing: '0.1em' }}>· 林晚棠</div>
          </>
        )}

        {inventory.length > 0 && (
          <>
            <div style={{ fontSize: 12, opacity: 0.5, letterSpacing: 2, marginTop: 18, marginBottom: 6 }}>随身物</div>

            {inventory.includes('notebook') && (
              <button
                onClick={openNotebook}
                style={notebookBtn}
                title="听到要紧的话会自动记下。点击查看。"
              >
                <span>📓 笔记本</span>
                {notebookEntries.length > 0 && (
                  <span style={notebookBadge}>{notebookEntries.length} 条线索</span>
                )}
              </button>
            )}

            {inventory.filter(id => id !== 'notebook').map(id => (
              <div
                key={id}
                style={itemRowClickable}
                onClick={() => setInspectedItem(id)}
                title="点击查看"
              >
                · {ITEMS[id].name}
              </div>
            ))}
          </>
        )}

        <hr className="divider" />
        <button onClick={newRun} className="action-btn">{S.newRun}</button>
        <button onClick={() => setSettingsOpen(true)} className="action-btn secondary">⚙ 设置</button>
        {authorMode && (
          <button onClick={() => setAuthorOpen(o => !o)} className="action-btn secondary">
            {S.authorPanel}
          </button>
        )}
      </aside>

      <main className="scene" data-npc={activeNpcId ?? cur} style={{ flex: 1 }}>
        <LocationView />
        {authorOpen && authorMode && <AuthorPanel onClose={() => setAuthorOpen(false)} />}
      </main>

      {!prologueShown && (
        <Prologue onContinue={() => { markPrologueShown(); startClock(); }} />
      )}
      {notebookOpen && <NotebookPanel onClose={closeNotebook} />}
      {inspectedItem && (
        <ItemDetail itemId={inspectedItem} onClose={() => setInspectedItem(null)} />
      )}
      <Clock />
      {prologueShown && !activeEnding && <TaskBadge />}
      <ToastHost />
      <ConfirmDialog />
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} onResetGame={hardReset} />}
      {finalEndingData && <EndingScreen data={finalEndingData} onRestart={newRun} />}
    </div>
  );
};

const TaskBadge: React.FC = () => (
  <div style={taskBadgeWrap}>
    <span style={taskBadgeTag}>任 务</span>
    <span style={taskBadgeText}>离开黄泉路</span>
  </div>
);

const taskBadgeWrap: React.CSSProperties = {
  position: 'fixed',
  top: 88,
  right: 18,
  zIndex: 5500,
  background: 'rgba(10,10,11,0.92)',
  border: '1px solid rgba(138,133,120,0.35)',
  padding: '8px 14px',
  fontFamily: 'inherit',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  minWidth: 128,
  pointerEvents: 'none'
};

const taskBadgeTag: React.CSSProperties = {
  fontSize: 9,
  letterSpacing: '0.4em',
  opacity: 0.5,
  marginBottom: 4,
  color: '#d8d4c8'
};

const taskBadgeText: React.CSSProperties = {
  fontSize: 14,
  letterSpacing: '0.18em',
  color: '#d8d4c8',
  fontWeight: 400
};

const ItemDetail: React.FC<{ itemId: ItemId; onClose: () => void }> = ({ itemId, onClose }) => {
  const item = ITEMS[itemId];
  return (
    <div style={itemBackdrop} onClick={onClose}>
      <div style={itemCard} onClick={e => e.stopPropagation()}>
        <h3 style={itemCardTitle}>{item.name}</h3>
        <p style={itemCardDesc}>{item.desc}</p>
        <button onClick={onClose} style={itemCardClose}>合 上</button>
      </div>
    </div>
  );
};

const notebookBtn: React.CSSProperties = {
  width: '100%',
  background: 'rgba(26,20,16,0.7)',
  color: '#b5a07a',
  border: '1px solid rgba(181,160,122,0.5)',
  padding: '8px 12px',
  marginBottom: 8,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: '0.1em',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center'
};

const notebookBadge: React.CSSProperties = {
  fontSize: 10,
  color: '#8a8578',
  letterSpacing: '0.05em'
};

const itemRowClickable: React.CSSProperties = {
  fontSize: 12,
  color: '#d8d4c8',
  opacity: 0.85,
  padding: '4px 6px',
  cursor: 'pointer',
  borderLeft: '2px solid transparent'
};

const itemBackdrop: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 4500,
  background: 'rgba(10,10,11,0.7)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: '4vh 4vw'
};

const itemCard: React.CSSProperties = {
  background: '#121215',
  border: '1px solid rgba(181,160,122,0.4)',
  maxWidth: 460, width: '100%',
  padding: '28px 32px',
  color: '#d8d4c8',
  fontFamily: 'inherit',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center'
};

const itemCardTitle: React.CSSProperties = {
  margin: '0 0 18px',
  color: '#b5a07a',
  fontSize: 18,
  fontWeight: 400,
  letterSpacing: '0.5em'
};

const itemCardDesc: React.CSSProperties = {
  margin: '0 0 22px',
  fontSize: 14,
  lineHeight: 2,
  color: '#d8d4c8',
  opacity: 0.92,
  whiteSpace: 'pre-wrap',
  letterSpacing: '0.05em'
};

const itemCardClose: React.CSSProperties = {
  background: 'transparent',
  color: '#9aa7a8',
  border: '1px solid rgba(154,167,168,0.4)',
  padding: '6px 24px',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 12,
  letterSpacing: '0.3em'
};
