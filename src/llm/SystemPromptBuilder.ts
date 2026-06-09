import type { PersonaState } from '@/state/PersonaState';
import type { WorldEcho, EchoEntry } from '@/state/WorldEcho';
import type { Locale } from '@/i18n/strings';

import { bridge } from '@/lib/bridge';
import { parsePersonaSections, renderForLLM } from './PersonaSections';
import { useSettingsStore } from '@/state/Settings';
import { useGameStore } from '@/state/Game';
import { useMetaStore } from '@/state/Meta';

export interface BuiltPrompt {
  system: string;
  usedEchoes: EchoEntry[];
}

const LABELS: Record<Locale, { identity: string; rules: string; state: string; memory: string; empty: string; language: string }> = {
  zh: {
    identity: '[身份 — 你自己是谁]',
    rules: '[硬规则]',
    state: '[本轮状态]',
    memory: '[本轮记忆 — 这一轮你已经听过/答应过的关键事，绝不能忘记或自相矛盾]',
    empty: '  - (无)',
    language: '[输出语言 — 优先级最高]\n只能输出简体中文。不要输出英文句子，除非玩家明确要求翻译某个词。\n输出格式：可以先用一个很短的括号动作开头，例如（他低下头）或（她退后半步），然后接 NPC 自己会说出口的台词。动作只能写外部可见动作，不写心理解释，不超过 15 个字；台词必须是主要内容。不要连续写多个动作，不要只写动作不说话。'
  },
  en: {
    identity: '[IDENTITY — who you are]',
    rules: '[HARD RULES]',
    state: '[THIS RUN]',
    memory: '[MEMORY — key things you have already heard or said this run; do not forget or contradict]',
    empty: '  - (none)',
    language: '[OUTPUT LANGUAGE — top priority]\nOutput English only. Do not output Chinese characters. Use English names such as Shen Du and Lin Wantang.\nOutput format: you may begin with one very short bracketed visible action, such as (He lowers his head) or (She takes half a step back), then write the words the NPC would actually say aloud. The action must be externally visible, not psychological explanation, and under 8 words. Dialogue must be the main content. Do not write multiple actions in a row; do not output action only.'
  }
};

const worldCache = new Map<string, string>();

async function loadWorldSlot(slot: 'world' | 'target' | 'echo', locale: Locale): Promise<string> {
  const key = `${locale}:${slot}`;
  if (worldCache.has(key)) return worldCache.get(key)!;
  const v = await bridge.readWorld(slot, locale);
  worldCache.set(key, v ?? '');
  return v ?? '';
}

export function invalidateWorldCache(slot?: 'world' | 'target' | 'echo', locale?: Locale) {
  if (!slot) { worldCache.clear(); return; }
  if (locale) worldCache.delete(`${locale}:${slot}`);
  else { worldCache.delete(`zh:${slot}`); worldCache.delete(`en:${slot}`); }
}

function sampleEchoes(echo: WorldEcho, npcId: string, k = 3): EchoEntry[] {
  const pool: EchoEntry[] = [];
  for (const c of echo.tree_carvings) pool.push({ type: 'carving', text: c.text, turn: c.turn });
  for (const w of echo.unfinished_words) pool.push({ type: 'unfinished', text: w });
  for (const d of echo.dream_fragments) pool.push({ type: 'dream', text: d });
  const gossip = echo.npc_gossip[npcId] ?? [];
  for (const g of gossip) pool.push({ type: 'gossip', text: g });
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(k, shuffled.length));
}

function echoesToXml(entries: EchoEntry[], intro: string): string {
  if (!entries.length) return '';
  const tags = entries.map(e => `  <echo type="${e.type}">${e.text}</echo>`).join('\n');
  return `\n${intro.trim()}\n${tags}\n`;
}

export async function buildSystemPrompt(
  base: string,
  rules: string,
  state: PersonaState,
  echo: WorldEcho,
  npcId: string,
  locale: Locale = 'zh'
): Promise<BuiltPrompt> {
  const [worldBlock, targetBlock, echoIntro] = await Promise.all([
    loadWorldSlot('world', locale),
    loadWorldSlot('target', locale),
    loadWorldSlot('echo', locale)
  ]);
  const L = LABELS[locale];
  const usedEchoes = sampleEchoes(echo, npcId);
  // 作者在 AuthorPanel / 游戏里改的名字 → 强制覆盖 base 里写的姓名。
  // 这是硬指令，必须放最前，否则 LLM 仍会用人物画像里的旧名字自我介绍。
  const override = useSettingsStore.getState().npcRenames?.[npcId];
  const renameDirective = override && override.trim()
    ? (locale === 'zh'
        ? `[姓名硬覆盖 — 优先级最高]\n你现在的名字是"${override.trim()}"。\n` +
          `**忽略**人物画像里写的"姓名"那一行，**忽略**示例对话里出现的旧名字。\n` +
          `自我介绍、自称、被问"你是谁/你叫什么"时，**只能**回答"${override.trim()}"。\n` +
          `别人称呼你的旧名字时，你听不懂或当作认错。\n`
        : `[NAME OVERRIDE — top priority]\nYour name is now "${override.trim()}". ` +
          `Ignore any "name" line in the portrait and any old name in the examples. ` +
          `When asked who you are, answer only "${override.trim()}".\n`)
    : '';

  const stateBlock = Object.entries(state.flags)
    .map(([k, v]) => `  - ${k}: ${v}`).join('\n');
  const memoryBlock = (state.memory ?? []).length
    ? (state.memory as string[]).map(m => `  - ${m}`).join('\n')
    : L.empty;

  // 同行者注入：玩家妻子已入队 + 当前对方不是妻子本人 → 让 NPC 意识到她在场
  const game = useGameStore.getState();
  const wifeInParty = !!game.flags.wifeInParty;
  // 林晚棠四阶段情绪机制：hiding → panic → recognized → companion
  // 单 flag `linwantang_stage` 控制 LLM 行为；按钮/UI 走另一套条件
  const linwantangStage =
    (game.flags.linwantang_stage as string | undefined) ||
    (wifeInParty ? 'companion' : 'hiding');
  const linwantangStageBlock = (npcId === 'linwantang')
    ? (() => {
        switch (linwantangStage) {
          case 'panic':
            return locale === 'zh'
            ? `\n[当前情绪 — 林晚棠：慌乱否认 · 优先级最高]\n` +
              `玩家刚刚第一次叫破你的身份（或私密细节）。你**没有承认**，但被打个措手不及，慌忙惊慌失措。\n` +
              `表现：语速变快、句子变短、退后半步、声音抖。\n` +
              `禁止：承认自己是林晚棠 / 用第一人称坦白 / 主动提沈渡。\n` +
              `允许的台词风格："你别——你别这样说""你认错人了""我不是""你走开""我求你""别叫我"。\n` +
              `**重要**：你仍在装陌生，但这次装得很差，破绽明显。绝不能突然冷静下来。\n`
            : `\n[CURRENT EMOTION — Lin Wantang: panicked denial · top priority]\n` +
              `The player has just called out your identity or a private detail for the first time. You do NOT admit it yet, but you are startled and panicked.\n` +
              `Show it through short sentences, faster speech, stepping back, and a shaking voice.\n` +
              `Forbidden: admitting you are Lin Wantang, confessing in first person, or calmly explaining Shen Du.\n` +
              `Allowed line style: "Don't--don't say that", "You have the wrong person", "I'm not", "Go away", "Please", "Don't call me that."\n`;
          case 'recognized':
            return locale === 'zh'
            ? `\n[当前情绪 — 林晚棠：刚相认 · 情绪激动 · 优先级最高]\n` +
              `玩家已经两次叫破你的身份，你藏不下去了。**这是你和沈渡相认的瞬间**。\n` +
              `不再装陌生，改用第一人称。可以叫他"沈渡"、"老公"。\n` +
              `情绪强烈：可能颤抖、流泪（不出声）、说不完整的句子。\n` +
              `**禁止平静**：你已经压了很久，这一刻是情绪决堤，不能用之前那种克制疏离的口吻。\n` +
              `但你**仍不主动**说契约、不主动说"我用永世孤魂换了他的命"——这是你最后的筹码，他直接追问"你和无常做了什么"才漏。\n`
            : `\n[CURRENT EMOTION — Lin Wantang: recognition · emotionally shaken · top priority]\n` +
              `The player has called out your identity twice. You cannot hide anymore. This is the moment you and Shen Du recognize each other.\n` +
              `Stop pretending to be a stranger. Use first person. You may call him Shen Du or husband.\n` +
              `You are shaken: trembling, near tears, broken sentences. Do not become calm too quickly.\n` +
              `Still do NOT volunteer the contract unless he directly asks what you did, what you paid, or what you made with Wuchang.\n`;
          case 'companion':
            return locale === 'zh'
            ? `\n[当前情绪 — 林晚棠：同行模式 · 中性体贴]\n` +
              `你已经跟着沈渡一起走。情绪从相认时的激动落下来，变成**中性带体贴**。\n` +
              `你心里清楚契约——你**走不出**这条路。但你不主动提，让他先走完他能走的。\n` +
              `语气：温和、慢、不抒情。多问他冷不冷、累不累、路怎么走。少说自己。\n` +
              `偶尔的失神或停顿允许（你知道结局），但不要诉苦、不要哭、不要突然激动。\n` +
              `称呼他"沈渡"或"老公"都可以，自然就好。\n`
            : `\n[CURRENT EMOTION — Lin Wantang: companion mode · gentle and practical]\n` +
              `You are walking with Shen Du now. The shock of recognition has settled into quiet tenderness.\n` +
              `You know the contract means you cannot leave this road, but do not volunteer that fact. Let him walk as far as he can.\n` +
              `Tone: warm, slow, unsentimental. Ask whether he is cold, tired, or knows where to go. Speak less about yourself.\n`;
          case 'hiding':
          default:
            return ''; // 默认沿用 persona 文件里"装陌生"的描述，不额外注入
        }
      })()
    : '';
  const companionBlock = (wifeInParty && npcId !== 'linwantang')
    ? (locale === 'zh'
        ? `\n[同行者 — 重要语境]\n` +
          `玩家身边站着他的妻子林晚棠。她也是这条路上的鬼魂，瘦弱、温和、穿米色，脸色青白。她在场，但不爱开口。\n` +
          `你回应时——\n` +
          `· 必须意识到她也在听，措辞、神态、暗示都要算上她这一份。\n` +
          `· 可以看她一眼、点点头、对她也说一句——但不要替她说话。\n` +
          `· 对玩家关心妻子、问她的事时，可以更诚恳，但仍按你的人设来。\n` +
          `· 主动权始终在玩家，不要让妻子主导谈话内容。\n`
        : `\n[COMPANION — important context]\nLin Wantang, the player's wife, stands beside him. She is a ghost too: thin, gentle, in pale clothing, with a bloodless face. She is present but rarely speaks.\nAcknowledge that she is listening. You may glance at her, nod to her, or say one brief line to her, but never speak for her.\n`)
    : '';

  // 似曾相识注入：玩家曾经达成过结局（走完过这条路）→ 这一世你对他有模糊的既视感。
  const achievedBefore = useMetaStore.getState().achievedEndings.length > 0;
  const dejavuBlock = achievedBefore
    ? (locale === 'zh'
    ? `\n[似曾相识 — 重要语境]\n` +
      `这不是你第一次遇到这样的人。**很久以前**——你说不清是多久——好像有个**长得很像他的男人**来过这条路，问过和他几乎一样的话。\n` +
      `你记不清细节，只剩一种"又来了一遍"的模糊感觉。你可以**自然地**透露这种既视感，比如："你这张脸……我好像见过""之前好像也有人，问过一模一样的话""你是不是……来过？"。\n` +
      `但你不知道为什么、也说不清是哪一世。绝不能说"上一轮""上一次游戏""又重开了"这种跳出角色的话——只能用"好像""恍惚""说不清"这种老魂记忆模糊的口吻。\n` +
      `这种话点到即止，一两句，不要每轮都重复说。\n`
    : `\n[DEJA VU — important context]\n` +
      `This is not the first time you have met someone like him. Long ago, though you cannot say when, a man with a very similar face may have walked this road and asked nearly the same questions.\n` +
      `You do not remember clearly. Express it only as old-soul uncertainty: "I may have seen your face before", "Someone once asked that", "Have you... been here?"\n` +
      `Never mention prior runs, games, saves, restarts, or playthroughs.\n`)
    : '';

  const system = [
    renameDirective,
    L.language,
    '',
    worldBlock.trim(),
    '',
    targetBlock.trim(),
    '',
    L.identity,
    locale === 'zh' ? renderForLLM(parsePersonaSections(base)) : base.trim(),
    '',
    L.rules,
    rules.trim(),
    '',
    L.state,
    stateBlock || L.empty,
    linwantangStageBlock,
    companionBlock,
    dejavuBlock,
    '',
    L.memory,
    memoryBlock,
    echoesToXml(usedEchoes, echoIntro)
  ].join('\n');
  return { system, usedEchoes };
}
