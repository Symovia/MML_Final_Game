// 解析 NPC base.zh.txt 的 4 段结构（与主角共同信息已并入人物画像，不再单列）。
// 标题以 `# xxx` 开头；正文一直延伸到下一个 `# ` 或文件末尾。

export type SectionKey =
  | 'portrait'        // 人物画像
  | 'proactive'       // 主动会说的信息
  | 'reactive'        // 被动信息
  | 'background'      // 背景剧情（玩家来到冥界之前发生的事）
  | 'examples';       // 示例对话

export interface PersonaSections {
  portrait: string;
  proactive: string;
  reactive: string;
  background: string;
  examples: string;
  // 任何未识别的段落，原样保存避免数据丢失
  extras: Array<{ heading: string; body: string }>;
}

// 中文标题 → key 的关键字匹配（宽松匹配，容许作者改字）
const HEADING_PATTERNS: Array<{ key: SectionKey; test: (h: string) => boolean }> = [
  { key: 'portrait',   test: h => /人物画像|画像|身份|人物档案/.test(h) },
  { key: 'proactive',  test: h => /主动/.test(h) },
  { key: 'reactive',   test: h => /被动|问起|追问/.test(h) },
  { key: 'background', test: h => /背景剧情|背景设定|背景|过往|前史|来到冥界之前/.test(h) },
  { key: 'examples',   test: h => /示例|对话样例|语调/.test(h) }
];

// 已删除段落的标题特征——遇到这些标题时，直接丢弃内容，不再写回文件
const DROPPED_HEADING = /共同信息|与主角|共同回忆/;

export const SECTION_LABELS_ZH: Record<SectionKey, string> = {
  portrait:   '人物画像',
  proactive:  '主动会说的信息',
  reactive:   '被动信息（问起才答）',
  background: '背景剧情',
  examples:   '示例对话'
};

// LLM 提示中给每段贴的"角色标签"——告诉模型这段在对话里要怎么用
export const SECTION_LLM_TAGS: Record<SectionKey, string> = {
  portrait:   '[人物画像 — 这是你的样子、年龄、性格底色，贯穿所有回应]',
  proactive:  '[开场策略 — 像真人那样主动找话头，可在对方沉默时使用]',
  reactive:   '[问到才答 — 不主动提；玩家问对了再漏，每次只漏一点]',
  background: '[背景剧情 — 玩家来到冥界之前发生在你身上的事。这是你的前史与心结，是问到具体往事时回答的依据。不要主动倒豆子，但在被玩家钩到对应话题（你的来历、过往、与重要人物的关系、死因、心愿）时，按这里说出实情，每次漏一小段，让对话有层次。绝不照搬此处文本——用你自己的语气重新讲。]',
  examples:   '[语调示范 — 学这种节奏、断句、停顿，但绝不照抄原句]'
};

export function parsePersonaSections(text: string): PersonaSections {
  const result: PersonaSections = {
    portrait: '', proactive: '', reactive: '', background: '', examples: '', extras: []
  };
  if (!text) return result;
  const lines = text.split(/\r?\n/);
  let curHeading: string | null = null;
  let buf: string[] = [];

  const flush = () => {
    if (curHeading === null) return;
    const body = buf.join('\n').replace(/^\n+|\n+$/g, '');
    // 与主角共同信息这段已废弃 —— 解析时直接丢，防止旧文件残留漏给 LLM
    if (DROPPED_HEADING.test(curHeading)) { buf = []; return; }
    const matched = HEADING_PATTERNS.find(p => p.test(curHeading!));
    if (matched && !result[matched.key]) {
      result[matched.key] = body;
    } else {
      result.extras.push({ heading: curHeading, body });
    }
    buf = [];
  };

  for (const line of lines) {
    const m = /^#\s+(.+?)\s*$/.exec(line);
    if (m) {
      flush();
      curHeading = m[1];
    } else {
      if (curHeading === null) {
        // 文件开头无标题的引言文字 → 视为 portrait 前言
        if (line.trim()) buf.push(line);
      } else {
        buf.push(line);
      }
    }
  }
  flush();
  // 如果完全没识别到任何段，把全文塞 portrait 兜底
  if (!result.portrait && !result.proactive && !result.reactive &&
      !result.background && !result.examples && result.extras.length === 0) {
    result.portrait = text.trim();
  }
  return result;
}

export function joinPersonaSections(s: PersonaSections): string {
  const parts: string[] = [];
  if (s.portrait)   parts.push(`# 人物画像\n\n${s.portrait}`);
  if (s.proactive)  parts.push(`# 主动会说的信息（像普通人开话头）\n\n${s.proactive}`);
  if (s.reactive)   parts.push(`# 被动信息（只有主角问起才一点点漏）\n\n${s.reactive}`);
  if (s.background) parts.push(`# 背景剧情\n\n${s.background}`);
  if (s.examples)   parts.push(`# 示例对话（学语调，别照抄内容）\n\n${s.examples}`);
  for (const ex of s.extras) parts.push(`# ${ex.heading}\n\n${ex.body}`);
  return parts.join('\n\n') + '\n';
}

// 给 LLM 用：每段前贴上角色标签，让模型知道每块文本的功能不一样
export function renderForLLM(s: PersonaSections): string {
  const parts: string[] = [];
  const push = (key: SectionKey, body: string) => {
    if (!body.trim()) return;
    parts.push(`${SECTION_LLM_TAGS[key]}\n${body.trim()}`);
  };
  push('portrait',   s.portrait);
  push('proactive',  s.proactive);
  push('reactive',   s.reactive);
  push('background', s.background);
  push('examples',   s.examples);
  for (const ex of s.extras) {
    parts.push(`[补充 — ${ex.heading}]\n${ex.body.trim()}`);
  }
  return parts.join('\n\n');
}
