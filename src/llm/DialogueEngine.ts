import { chat, ChatMessage } from './OllamaClient';
import { buildSystemPrompt } from './SystemPromptBuilder';
import { checkOutput, fallback } from './OutputGuard';
import { usePersonaStore } from '@/state/PersonaState';
import { useEchoStore } from '@/state/WorldEcho';
import { useSettingsStore } from '@/state/Settings';
import { useGameStore } from '@/state/Game';
import { useNotebookStore } from '@/state/Notebook';
import { useToastStore } from '@/state/Toast';
import { entityByNpcId, displayName } from '@/world/entities';
import { STRINGS } from '@/i18n/strings';

import { bridge } from '@/lib/bridge';

const promptCache = new Map<string, { base: string; rules: string }>();

async function loadPersona(npcId: string, locale: 'zh' | 'en') {
  const key = `${locale}:${npcId}`;
  if (promptCache.has(key)) return promptCache.get(key)!;
  const [base, rules] = await Promise.all([
    bridge.readPersona(npcId, 'base', locale),
    bridge.readPersona(npcId, 'rules', locale)
  ]);
  const p = { base, rules };
  promptCache.set(key, p);
  return p;
}

export function invalidatePersonaCache(npcId?: string) {
  if (!npcId) { promptCache.clear(); return; }
  for (const k of Array.from(promptCache.keys())) {
    if (k.endsWith(`:${npcId}`)) promptCache.delete(k);
  }
}

export interface SpeakOptions {
  onToken?: (t: string) => void;
  temperature?: number;
  maxRetries?: number;
}

export interface NpcSpeechLine {
  text: string;
  actionText?: string;
}

export function parseNpcSpeech(text: string): NpcSpeechLine {
  const actions: string[] = [];
  let speech = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/（([^（）]*)）/g, (_m, action: string) => {
      if (action.trim()) actions.push(action.trim());
      return ' ';
    })
    .replace(/\(([^()]*)\)/g, (_m, action: string) => {
      if (action.trim()) actions.push(action.trim());
      return ' ';
    })
    .replace(/\[([^\[\]]*)\]/g, (_m, action: string) => {
      if (action.trim()) actions.push(action.trim());
      return ' ';
    })
    .replace(/\*([^*]{0,160})\*/g, (_m, action: string) => {
      if (action.trim()) actions.push(action.trim());
      return ' ';
    })
    .replace(/^[\s:：,，.。!！?？;；、\-]+/, '')
    .replace(/[\s:：,，.。!！?？;；、\-]+$/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  speech = speech.replace(/^["“”]+|["“”]+$/g, '').trim();
  return { text: speech, actionText: actions.join(' / ') || undefined };
}

export function cleanNpcSpeech(text: string): string {
  return parseNpcSpeech(text).text;
}

export async function speak(
  npcId: string,
  userText: string,
  opts: SpeakOptions = {}
): Promise<NpcSpeechLine> {
  const locale = useSettingsStore.getState().locale;
  const { base, rules } = await loadPersona(npcId, locale);
  const stateStore = usePersonaStore.getState();
  const state = stateStore.personas[npcId] ?? { flags: {}, history: [] };
  const echo = useEchoStore.getState().data;

  const { system, usedEchoes } = await buildSystemPrompt(base, rules, state, echo, npcId, locale);

  // 仅保留最近 4 轮对话，防止模型自我模仿导致越来越机器人
  const recentHistory = state.historyLocale === locale ? state.history.slice(-8) : [];

  // 主动喂线索机制（仅 3 个主道鬼魂）：连续 4 轮玩家没钩到新信息 → 这一轮注入隐藏提示，
  // 让 NPC 自然漏一条没说过的事。隐藏提示只进本次 messages，不写历史，玩家看不见。
  let userMessageContent = userText;
  if (QUIET_TRIGGER_NPCS.has(npcId)) {
    const quiet = Number(useGameStore.getState().flags[`quietTurns_${npcId}`] ?? 0);
    if (quiet >= 4) {
      userMessageContent = userText + (locale === 'zh'
        ? '\n\n（系统提示。玩家看不到这一段：你已经连续 4 轮没主动给出新信息了。这一次的回应里，请**用你的语气自然地**多漏一条玩家还没听过的事——可以是被动信息里某个尚未触碰的话题（偷渡客 / 石水缸 / 无常 / 古槐 / 发簪 / 芮汐 / 离开方法等）。用一个钩子的方式带出，短，一两句，不突兀，像是话题自然延伸过去的。开头先正常回应玩家这句话，再衔接到新信息。）'
        : '\n\n(System note, invisible to the player: you have gone 4 turns without offering new information. In this reply, naturally leak one thing the player has not heard yet, in your own voice. Possible topics: the smuggler, the stone water jar, Wuchang, the ancient tree, the hairpin, Ruixi, or ways to leave. Keep it short, one or two sentences, and connect it naturally after first answering the player.)');
    }
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: system },
    ...recentHistory,
    { role: 'user', content: userMessageContent }
  ];

  const maxRetries = opts.maxRetries ?? 3;
  let lastText = '';
  let lastMatch = '';

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const text = await chat(messages, {
      model: useSettingsStore.getState().selectedModel,
      temperature: opts.temperature ?? 0.7,
      onToken: attempt === 0 ? opts.onToken : undefined
    });
    const parsed = parseNpcSpeech(text);
    const cleanedText = parsed.text || text.trim();
    const check = checkOutput(cleanedText, [], locale);
    lastText = cleanedText;
    await bridge.appendLog({
      ts: Date.now(), npcId, attempt,
      user: userText, assistant: cleanedText,
      ok: check.ok, matched: check.matched,
      echoes: usedEchoes
    });
    if (check.ok) {
      stateStore.pushHistory(npcId, userText, cleanedText);
      autoRecordMemory(npcId, userText, cleanedText);
      detectWorldUnlocks(npcId, cleanedText);
      const gotNewClue = extractNotebookClues(npcId, cleanedText);
      // 主动喂线索 · 计数器更新
      if (QUIET_TRIGGER_NPCS.has(npcId)) {
        const game = useGameStore.getState();
        const cur = Number(game.flags[`quietTurns_${npcId}`] ?? 0);
        game.setFlag(`quietTurns_${npcId}`, gotNewClue ? 0 : cur + 1);
      }
      return { text: cleanedText, actionText: parsed.actionText };
    }
    lastMatch = check.matched ?? '';
  }

  const parsedFallback = parseNpcSpeech(fallback(npcId, locale));
  const fb = parsedFallback.text || fallback(npcId, locale);
  stateStore.pushHistory(npcId, userText, fb);
  console.warn(`[guard] ${npcId} fell back after ${maxRetries} retries, last match: ${lastMatch}`);
  return { text: fb, actionText: parsedFallback.actionText };
}

// 实时记忆抽取：从最近一轮 user/assistant 文本里挑出"关键事实"贴到 NPC 的便利贴上。
// 走纯规则不调 LLM——便宜、稳定、玩家无感。
const KEY_TOKENS = /(媳妇|老婆|妻子|林晚棠|晚棠|沈渡|沈工|桥|工地|保温杯|热水|戒指|火锅|追忆似水年华|扉页|建筑工人|发簪|无常|契约|签|船票|缸|轮回|忘川|小圆|老张|卖花婆|偷渡客|瘦子|古槐|树根|芮汐|wife|husband|Lin Wantang|Wantang|Shen Du|bridge|construction|thermos|ring|hairpin|Wuchang|contract|boat ticket|jar|rebirth|River of Forgetting|Xiaoyuan|Lao Zhang|Flower Granny|smuggler|ancient tree|roots|Ruixi)/i;

function autoRecordMemory(npcId: string, userText: string, assistantText: string) {
  const stateStore = usePersonaStore.getState();
  const u = userText.trim();
  const a = assistantText.trim();

  // 玩家说的：只要含关键词或长度足够（≥6 字）且不是单纯的疑问句，就记一笔。
  if (u && (KEY_TOKENS.test(u) || (u.length >= 6 && !/^[^一-龥]*[？?]?$/.test(u) && !/^(你好|嗨|嘿|喂)/.test(u)))) {
    const prefix = useSettingsStore.getState().locale === 'en' ? 'Player said' : '玩家说过';
    stateStore.addMemory(npcId, `${prefix}: "${u.slice(0, 40)}"`);
  }
  // 自己说的：只挑含关键剧情词的那一句，截前 40 字。避免每条 AI 回复都记。
  if (a && KEY_TOKENS.test(a)) {
    // 切到第一句结束（句号 / 问号 / 感叹号 / 中文句号），最长 50 字
    const firstSentence = a.split(/[。？！?!]/)[0].slice(0, 50);
    if (firstSentence.length >= 4) {
      const prefix = useSettingsStore.getState().locale === 'en' ? 'You just said' : '你刚说过';
      stateStore.addMemory(npcId, `${prefix}: "${firstSentence}"`);
    }
  }
}

// 世界解锁器：NPC 提到某些剧情节点 → 自动设 flag，主路 UI 据此解锁岔道入口。
const UNLOCK_RULES: Array<{ flag: string; pattern: RegExp }> = [
  { flag: 'heard_about_tank',       pattern: /水缸|石缸|那口缸|一口缸|缸里|缸边|缸底|缸壁|青灰石缸|船票|stone (water )?jar|water jar|black water|boat ticket/i },
  { flag: 'heard_about_smuggler',   pattern: /偷渡客|瘦子|陈三更|忘川先生|记忆贩子|老鬼|蛇头|青石上.*?坐|岔道.*?石头|smuggler|thin (man|figure)|Chen Sangeng|memory trader|River of Forgetting|polished stone/i },
  { flag: 'heard_about_wilderness', pattern: /无常|灰袍|旷野最深处|旷野深处|黑白无常|爷台|生死簿外|Wuchang|grey-?robed|grey robe|deep wasteland|Book of Life and Death/i },
  { flag: 'heard_about_tree',       pattern: /古槐|槐树|大槐树|树根|深处.*?槐|ancient (locust )?tree|locust tree|tree roots|old tree/i }
];

function detectWorldUnlocks(_npcId: string, assistantText: string) {
  const game = useGameStore.getState();
  for (const { flag, pattern } of UNLOCK_RULES) {
    if (!game.flags[flag] && pattern.test(assistantText)) {
      game.setFlag(flag, true);
    }
  }
}

// 笔记本话题：命中即抽一句最相关的话作摘要贴到笔记本。
// subjectNpcId：这个话题的"本人"是谁——本人讲自己不算"线索"，跳过抽取
const NOTEBOOK_TOPICS: Array<{ topicId: string; topic: string; pattern: RegExp; subjectNpcId?: string }> = [
  { topicId: 'smuggler', topic: '偷渡客',    pattern: /(偷渡客|瘦子|瘦的|那瘦|瘦小|陈三更|老陈|老鬼|忘川先生|记忆贩子|蛇头|收记忆|心头肉|那碗黑水|黑水碗|岔道里那个|smuggler|thin (man|figure)|Chen Sangeng|memory trader|black water bowl)/i, subjectNpcId: 'smuggler' },
  { topicId: 'tank',     topic: '石水缸',    pattern: /(水缸|石缸|青灰石缸|那口缸|那缸|缸壁|缸底|缸里|船票|缸里的水|缸边|stone (water )?jar|water jar|black water|boat ticket)/i },
  { topicId: 'wuchang',  topic: '无常',      pattern: /(无常|灰袍|灰袍子|那位大人|生死簿外|爷台|旷野最深处|Wuchang|grey-?robed|grey robe|deep wasteland|Book of Life and Death)/i,    subjectNpcId: 'wuchang' },
  { topicId: 'contract', topic: '契约',      pattern: /(契约|签下|换一人|永世孤魂|一份永世|两份永世|一人换一人|contract|signed|exchange|lonely ghost forever|one life for another)/i },
  { topicId: 'tree',     topic: '古槐树',    pattern: /(古槐|槐树|大槐树|树根|深处.*树|ancient (locust )?tree|locust tree|tree roots|old tree)/i },
  { topicId: 'hairpin',  topic: '发簪',      pattern: /(发簪|簪子|那支簪|hairpin)/i },
  { topicId: 'ruixi',    topic: '芮汐',      pattern: /(芮汐|跳进缸|死过两次的姑娘|缸里有人|Ruixi|jumped into the jar|died twice|someone in the jar)/i },
  { topicId: 'wife',     topic: '林晚棠',    pattern: /(林晚棠|晚棠|沈工媳妇|你媳妇|你老婆|你妻子|穿米色|Lin Wantang|Wantang|your wife|your spouse|pale clothing)/i,     subjectNpcId: 'linwantang' },
  { topicId: 'replacement', topic: '隐藏出路 · 化身无常', pattern: /(化身无常|换我|成为无常|下一任无常|永与.*恐惧|无常.*法术|送.*回阳间|become Wuchang|replace me|next Wuchang|send.*back to the living world)/i },
  { topicId: 'deadline',    topic: '时间 · 12:00',       pattern: /(午夜|12:00|时间.*到|期限|哨兵|midnight|deadline|time.*up|sentry)/i },
  { topicId: 'exit',        topic: '离开的方法',         pattern: /(往生门|忘川|两条.*路|三条|三种|三个出路|换记忆|回阳间|下一道|gate of rebirth|River of Forgetting|ways? out|trade memory|return to the living world)/i }
];

// 挑最长的命中句作摘要——比"第一句"信息量更大
function pickSentence(text: string, pattern: RegExp): string {
  const sentences = text.split(/(?<=[。！？!?\.])\s*/).filter(s => s.trim().length > 0);
  let best = '';
  for (const s of sentences) {
    if (!pattern.test(s)) continue;
    const cleaned = s.trim().replace(/^[（(].*?[）)]/, '').trim();
    if (cleaned.length < 12) continue;             // 短句通常没有干货
    if (cleaned.length > best.length) best = cleaned;
  }
  return best.slice(0, 100);
}

// 主道 3 鬼魂：连续 4 轮玩家没钩到新信息时，强制下一轮喂一条
const QUIET_TRIGGER_NPCS = new Set(['laozhang', 'maihuapo', 'xiaoyuan']);

function extractNotebookClues(npcId: string, assistantText: string): boolean {
  const ent = entityByNpcId(npcId);
  if (!ent) return false;
  const known = useGameStore.getState().knownEntities;
  const source = displayName(ent, known);
  const notebook = useNotebookStore.getState();
  const toast = useToastStore.getState();

  let anyNew = false;
  for (const t of NOTEBOOK_TOPICS) {
    // 跳过：当前 NPC 就是这个话题的本人（无常说"无常"、林晚棠说"晚棠"等，是自我引用，不是线索）
    if (t.subjectNpcId && t.subjectNpcId === npcId) continue;
    if (!t.pattern.test(assistantText)) continue;
    const summary = pickSentence(assistantText, t.pattern);
    if (!summary) continue;
    const result = notebook.addOrUpdate({ topicId: t.topicId, topic: t.topic, source, summary });
    if (result === 'new') anyNew = true;
  }
  // 只有"全新线索"才弹 Toast——同源同话题换个说法不再打扰
  if (anyNew) toast.push(STRINGS[useSettingsStore.getState().locale].clueUpdated, 'clue');
  return anyNew;
}

// 旁白器：与 NPC 人格无关。给一段第三人称的场景白描——
// 玩家做的动作会引起的画面、声响、空气、光线、对方身上的细微变化。
// 不替任何角色说话，不解释心理，不引导剧情。
export async function narrate(
  sceneHint: string,
  actionText: string,
  opts: SpeakOptions = {}
): Promise<string> {
  const locale = useSettingsStore.getState().locale;
  const sys = locale === 'zh'
    ? [
        '你是《黄泉引渡》这部叙事的"旁白"。冷、克制、像老电影的字幕。',
        '只描写**外部场景**：画面、声响、空气、光线、物件、对方身上肉眼可见的细微变化。',
        '硬规则：',
        '- 用第三人称。不要替任何角色说话，不要写"他想……"、"她以为……"这类心理。',
        '- 不解释剧情，不预告下一步，不给玩家提示。',
        '- 一到两句，最多两行。停顿用「——」或省略号。',
        '- 不复述玩家的动作原文，写它**落在场景里**之后的那一瞬。',
        '- 没事就少写。空气、风、灰、湿，是你的常用词。'
      ].join('\n')
    : [
        'You are the narrator of Huangquan. Cold, restrained, like an old film subtitle.',
        'Describe ONLY the external scene: images, sounds, air, light, objects, visible micro-changes on the other person.',
        'Rules: third-person; no inner thoughts; no plot exposition; one to two short lines; do not echo the action verbatim — write the moment AFTER it lands.'
      ].join('\n');

  const user = locale === 'zh'
    ? `场景：${sceneHint}\n玩家刚刚做的动作："${actionText}"\n请用一两句旁白白描这一瞬。`
    : `Scene: ${sceneHint}\nThe player just did: "${actionText}"\nWrite a one or two-line narration of this moment.`;

  const messages: ChatMessage[] = [
    { role: 'system', content: sys },
    { role: 'user', content: user }
  ];
  return chat(messages, {
    model: useSettingsStore.getState().selectedModel,
    temperature: opts.temperature ?? 0.6,
    onToken: opts.onToken
  });
}
