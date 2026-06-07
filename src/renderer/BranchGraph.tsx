import React, { useState } from 'react';
import { useGameStore, type GameState } from '@/state/Game';
import { useMetaStore } from '@/state/Meta';

// ============ 数据结构 ============

export type NodeKind = 'start' | 'scene' | 'milestone' | 'ending';

export interface BranchNode {
  id: string;
  label: string;
  description: string;
  trigger?: string;        // 触发条件
  result?: string;         // 结局结果
  kind: NodeKind;
  endingId?: 'one' | 'two' | 'three' | 'four' | 'five' | 'six';
  x: number;
  y: number;
  visited: (s: GameState) => boolean;
  // 该节点是哪些 endingId 的必经路；用于"以前走过的路径变淡"判定。
  // 结局节点不用填（自身的 endingId 已经在 achievedEndings 里判定）。
  inPathOf?: string[];
}

export interface BranchEdge {
  from: string;
  to: string;
}

// ============ 节点定义 ============
// 4 列：起点 → 主道 → 场景/里程碑 → 结局

export const BRANCH_NODES: BranchNode[] = [
  // ── Col 0：起点 ──
  {
    id: 'start', kind: 'start',
    label: '推门', x: 30, y: 280,
    description: '沈渡心梗倒下，灵魂跟着身体推到抢救室门口——推开门，是黄泉路。',
    visited: () => true,
    inPathOf: ['one', 'two', 'three', 'four', 'five', 'six']
  },

  // ── Col 1：主道 ──
  {
    id: 'main', kind: 'scene',
    label: '黄泉路·主道', x: 180, y: 280,
    description: '灰土路，雾贴地走，鬼魂三三两两往同一深处去。',
    trigger: '推开抢救室门后自动进入',
    visited: s => !!s.visited.main_road,
    inPathOf: ['one', 'two', 'three', 'four', 'five', 'six']
  },

  // ── Col 2：4 个场景 + 主道选项 ──
  {
    id: 'go_reincarnate', kind: 'milestone',
    label: '走入轮回', x: 360, y: 60,
    description: '主路常驻入口，跳入往生门去下一世。',
    trigger: '主道点「走入轮回」并确认离开',
    visited: s => !!s.flags.ending_one || !!s.flags.ending_two,
    inPathOf: ['one', 'two']
  },
  {
    id: 'smuggler_path', kind: 'scene',
    label: '岔道·磨光石', x: 360, y: 150,
    description: '岔道尽头一块磨亮的青石，瘦小的偷渡客坐在上面三百年。',
    trigger: 'NPC 提到偷渡客 / 瘦子等关键词后解锁',
    visited: s => !!s.visited.smuggler_path,
    inPathOf: ['three', 'four', 'five']
  },
  {
    id: 'tank_path', kind: 'scene',
    label: '岔道·灰白空地', x: 360, y: 230,
    description: '空地中央一口青灰石缸，缸壁刻字，缸底有传说。',
    trigger: 'NPC 提到水缸 / 石缸 / 船票等关键词后解锁',
    visited: s => !!s.visited.water_tank_path,
    inPathOf: ['four']
  },
  {
    id: 'tree_path', kind: 'scene',
    label: '古槐树', x: 360, y: 310,
    description: '深处荒道一棵巨槐，树根凹陷里藏着妻子林晚棠。',
    trigger: 'NPC 提到古槐 / 槐树 等关键词后解锁',
    visited: s => !!s.visited.ancient_tree,
    inPathOf: ['two', 'five', 'six']
  },
  {
    id: 'wild_path', kind: 'scene',
    label: '岔道·旷野深处', x: 360, y: 390,
    description: '主路尽头转个方向，路就消失了。灰袍的无常背对人立着。',
    trigger: 'NPC 提到无常 / 灰袍 等关键词后解锁',
    visited: s => !!s.visited.wilderness,
    inPathOf: ['six']
  },

  // ── Col 3：里程碑 / 选择点 ──
  {
    id: 'has_ticket', kind: 'milestone',
    label: '拿到船票', x: 540, y: 200,
    description: '走近石水缸，看到恐惧景象后挣扎中拿到船票。',
    trigger: '水缸场景 → 走近石水缸 → 挣扎中拿到船票',
    visited: s => s.inventory.includes('boat_ticket'),
    inPathOf: ['four']  // 凭船票走结局 4 的支路（与 has_hairpin 二选一）
  },
  {
    id: 'has_hairpin', kind: 'milestone',
    label: '拿到发簪', x: 540, y: 260,
    description: '在水缸边对水说出"芮汐"，缸震颤，再探索水缸即可拿到锈簪。',
    trigger: '水缸场景 → 说出"芮汐" → 探索水缸',
    visited: s => s.inventory.includes('hairpin'),
    inPathOf: ['four', 'five']
  },
  {
    id: 'wife_known', kind: 'milestone',
    label: '认出妻子', x: 540, y: 320,
    description: '在古槐树下叫破"林晚棠 / 晚棠"，或经多次观察发现树根里的呼吸。',
    trigger: '古槐场景 → 观察 / 喊她的名字 / 用私密细节钩到她',
    visited: s => !!s.knownEntities.linwantang,
    inPathOf: ['two', 'five', 'six']
  },
  {
    id: 'wife_party', kind: 'milestone',
    label: '妻子同行', x: 540, y: 380,
    description: '与妻子对话 3 轮以上 + 已认出 → 出现「带林晚棠离开」按钮。',
    trigger: '认出妻子 + 对话满 3 轮 + 点「带林晚棠离开」',
    visited: s => !!s.flags.wifeInParty,
    inPathOf: ['two', 'five', 'six']
  },
  {
    id: 'wuchang_fear', kind: 'milestone',
    label: '无常问恐惧', x: 540, y: 440,
    description: '妻子在队 + 3 次坚持两人一起离开 → 无常发问"你最恐惧的事物"。',
    trigger: '旷野无常对话 + 妻子同行 + 坚持 3 次',
    visited: s => !!s.flags.wuchang_asked_fear,
    inPathOf: ['six']
  },
  {
    id: 'wuchang_offer', kind: 'milestone',
    label: '化身代价已示', x: 540, y: 500,
    description: '说出最恐惧的事物 → 无常用芮汐故事解释 → 提出「化身无常」的代价。',
    trigger: '在恐惧问答中输入答案 → 等待无常说完芮汐',
    visited: s => !!s.flags.wuchang_offered_replacement,
    inPathOf: ['six']
  },

  // ── Col 4：6 个结局 ──
  {
    id: 'end_1', kind: 'ending', endingId: 'one',
    label: '结局一·独自轮回', x: 740, y: 30,
    description: '没找到妻子，独自走入往生门转世。',
    trigger: '妻子未入队 + 主道点「走入轮回」',
    result: '他先妻一步踏入下一世，没找到她，没带走她。',
    visited: s => !!s.flags.ending_one
  },
  {
    id: 'end_2', kind: 'ending', endingId: 'two',
    label: '结局二·妻被契约带走', x: 740, y: 100,
    description: '带妻一同走向往生门，但无常因契约把她拽回，沈渡独自转世。',
    trigger: '妻子已入队 + 主道点「走入轮回」',
    result: '雾里她最后说了句"对不起"。沈渡至死不知她为他签了什么。',
    visited: s => !!s.flags.ending_two
  },
  {
    id: 'end_3', kind: 'ending', endingId: 'three',
    label: '结局三·偷渡失忆', x: 740, y: 175,
    description: '没凭证给偷渡客，喝下黑水换记忆离开。',
    trigger: '无船票 + 无发簪交付 + 偷渡客失忆问答选「是」',
    result: '医院醒来，对妻子的一切——名字、脸、那只半剥的橘子——一概不识。',
    visited: s => !!s.flags.ending_three
  },
  {
    id: 'end_4', kind: 'ending', endingId: 'four',
    label: '结局四·偷渡留忆', x: 740, y: 250,
    description: '凭船票或交发簪让偷渡客豁免记忆，保留全部记忆回阳间。',
    trigger: '妻不在队 + (有船票 OR 交出发簪) → 准备离开',
    result: '医院醒来，记得她的一切——她已经不在了。',
    visited: s => !!s.flags.ending_four
  },
  {
    id: 'end_5', kind: 'ending', endingId: 'five',
    label: '结局五·妻被无常抓走', x: 740, y: 330,
    description: '带妻经偷渡客离开，雾里无常现身把妻带走，沈渡被送回阳间。',
    trigger: '妻子在队 + 已交发簪 → 偷渡客「准备离开」（没交发簪则被拒）',
    result: '医院醒来，她的床是空的——他不知道她从一开始就没打算和他一起走。',
    visited: s => !!s.flags.ending_five
  },
  {
    id: 'end_6', kind: 'ending', endingId: 'six',
    label: '结局六·化身无常', x: 740, y: 420,
    description: '接受成为下一任无常，以永世与恐惧作伴的代价换妻子重返阳间。',
    trigger: '妻子在队 + 无常 3 次坚持 + 答完恐惧 + 接受化身代价',
    result: '他在医院醒来，沿熟悉走廊走到妻子病房——她活着，在他怀里慢慢睡去。',
    visited: s => !!s.flags.ending_six
  }
];

// ============ 边定义 ============

export const BRANCH_EDGES: BranchEdge[] = [
  { from: 'start', to: 'main' },

  { from: 'main', to: 'go_reincarnate' },
  { from: 'main', to: 'smuggler_path' },
  { from: 'main', to: 'tank_path' },
  { from: 'main', to: 'tree_path' },
  { from: 'main', to: 'wild_path' },

  { from: 'go_reincarnate', to: 'end_1' },
  { from: 'go_reincarnate', to: 'end_2' },

  { from: 'smuggler_path', to: 'end_3' },
  { from: 'smuggler_path', to: 'end_4' },
  { from: 'smuggler_path', to: 'end_5' },

  { from: 'tank_path', to: 'has_ticket' },
  { from: 'tank_path', to: 'has_hairpin' },
  { from: 'has_ticket',  to: 'end_4' },
  { from: 'has_hairpin', to: 'end_4' },
  { from: 'has_hairpin', to: 'end_5' },
  // 移除 has_ticket → end_5：船票不再是结局 5 的凭证，只发簪是

  { from: 'tree_path',  to: 'wife_known' },
  { from: 'wife_known', to: 'wife_party' },
  { from: 'wife_party', to: 'end_2' },
  { from: 'wife_party', to: 'end_5' },
  { from: 'wife_party', to: 'wuchang_fear' },

  { from: 'wild_path',     to: 'wuchang_fear' },
  { from: 'wuchang_fear',  to: 'wuchang_offer' },
  { from: 'wuchang_offer', to: 'end_6' }
];

// ============ 组件 ============

const WIDTH = 880;
const HEIGHT = 560;

const NODE_W = 132;
const NODE_H_RECT = 28;
const NODE_H_ENDING = 36;

export const BranchGraph: React.FC<{ currentEnding?: string }> = ({ currentEnding }) => {
  const state = useGameStore(s => s);
  const achievedEndings = useMetaStore(s => s.achievedEndings);
  const visitedNodes = useMetaStore(s => s.visitedNodes);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const isCurrent = (n: BranchNode) => !!(currentEnding && n.endingId === currentEnding);
  // 标记 state 仅用于类型推断保留——节点是否在路径上由静态 inPathOf 判定，不再用本轮 visited
  void state;

  // 未达成（任何层都没走过）→ 10 个 * 遮蔽；走过（含历次）→ 显示原文
  const maskText = (text: string | undefined, anyVisible: boolean): string => {
    if (!text) return '';
    if (anyVisible) return text;
    return '**********';
  };
  // 边的亮度（**按结局路径归属判定**，而不是按"两端是否走过"）：
  //   - bright: 这条边在【本次结局】的必经路上 → 朱砂红高亮
  //   - faded: 这条边在【其它已达成结局】的必经路上 → 同色朱砂红，低不透明度（颜色不变只变暗淡）
  //   - dim:   不在任何已达成结局路径上 → 灰
  type EdgeTier = 'bright' | 'faded' | 'dim';
  const nodeOnEndingPath = (n: BranchNode, endingId: string): boolean => {
    if (n.endingId === endingId) return true;
    return !!n.inPathOf?.includes(endingId);
  };
  const edgeOnEndingPath = (e: BranchEdge, endingId: string): boolean => {
    const f = BRANCH_NODES.find(n => n.id === e.from);
    const t = BRANCH_NODES.find(n => n.id === e.to);
    if (!f || !t) return false;
    return nodeOnEndingPath(f, endingId) && nodeOnEndingPath(t, endingId);
  };
  const edgeTier = (e: BranchEdge): EdgeTier => {
    if (currentEnding && edgeOnEndingPath(e, currentEnding)) return 'bright';
    if (achievedEndings.some(eid => edgeOnEndingPath(e, eid))) return 'faded';
    return 'dim';
  };

  // 节点同样按"路径归属"判定，逻辑与边一致：
  //   - currentEnding: 本次结局自身节点（米金★发光）
  //   - currentPath:   本次结局路径上的其它节点（朱砂红高亮）
  //   - pastPath:      其它已达成结局路径上的节点（同色朱砂红，但不透明度低）
  //   - none:          不在任何已达成结局路径上 → 灰 + ** 遮蔽
  type NodeTier = 'currentEnding' | 'currentPath' | 'pastPath' | 'none';
  const nodeTier = (n: BranchNode): NodeTier => {
    if (isCurrent(n)) return 'currentEnding';
    if (currentEnding && nodeOnEndingPath(n, currentEnding)) return 'currentPath';
    if (achievedEndings.some(eid => nodeOnEndingPath(n, eid))) return 'pastPath';
    // 兜底：真实走过但不在任何已达成结局路径上 → 也算 pastPath
    if (visitedNodes.includes(n.id)) return 'pastPath';
    return 'none';
  };

  const selected = selectedId ? BRANCH_NODES.find(n => n.id === selectedId) ?? null : null;

  // Bezier 曲线连接两节点的右中点 → 左中点
  const edgePath = (e: BranchEdge): string => {
    const f = BRANCH_NODES.find(n => n.id === e.from);
    const t = BRANCH_NODES.find(n => n.id === e.to);
    if (!f || !t) return '';
    const fH = f.kind === 'ending' ? NODE_H_ENDING : NODE_H_RECT;
    const tH = t.kind === 'ending' ? NODE_H_ENDING : NODE_H_RECT;
    const x1 = f.x + NODE_W;
    const y1 = f.y + fH / 2;
    const x2 = t.x;
    const y2 = t.y + tH / 2;
    const cx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
  };

  return (
    <div style={wrap}>
      <h3 style={titleStyle}>剧 情 分 支 图</h3>
      <div style={legend}>
        <span style={{ color: '#b04a3c' }}>━</span> 已走过的路径&nbsp;&nbsp;
        <span style={{ color: '#5a5a52' }}>━</span> 未达成的路径&nbsp;&nbsp;
        <span style={{ color: '#d8b466' }}>★</span> 本次结局&nbsp;&nbsp;
        <span style={{ opacity: 0.6 }}>（点击节点查看详情）</span>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        style={{ width: '100%', maxWidth: 880, display: 'block', cursor: 'default' }}
        onClick={() => setSelectedId(null)}
      >
        {/* 发光滤镜（用于当前结局节点）*/}
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* 边 — 3 档亮度（faded 与 bright **同色**，仅靠透明度区分）*/}
        {BRANCH_EDGES.map((e, i) => {
          const tier = edgeTier(e);
          // 关键：faded 不换颜色，仍用 #b04a3c，只是更暗
          const stroke = tier === 'dim' ? '#3a3a3a' : '#b04a3c';
          const width = tier === 'bright' ? 2.0 : tier === 'faded' ? 1.2 : 0.9;
          const opacity = tier === 'bright' ? 1.0 : tier === 'faded' ? 0.3 : 0.25;
          return (
            <path
              key={`e${i}`}
              d={edgePath(e)}
              fill="none"
              stroke={stroke}
              strokeWidth={width}
              opacity={opacity}
            />
          );
        })}

        {/* 节点 — 按"路径归属"4 档（同色，靠 opacity 区分；current 节点★发光突出）*/}
        {BRANCH_NODES.map(n => {
          const tier = nodeTier(n);
          const current = tier === 'currentEnding';
          const onCurPath = tier === 'currentPath';
          const onPastPath = tier === 'pastPath';
          const revealed = tier !== 'none';
          const isEnding = n.kind === 'ending';
          const isSelected = selectedId === n.id;
          const h = isEnding ? NODE_H_ENDING : NODE_H_RECT;

          // current = 米金实心；其它路径节点都用同色朱砂红，靠 opacity 区分（颜色不变）
          const fill = current ? '#b04a3c'
            : onCurPath ? (isEnding ? '#2a1815' : '#1a1410')
            : onPastPath ? (isEnding ? '#1a100e' : '#120f0c')
            : (isEnding ? '#0e0c0a' : '#0a0a0b');
          const stroke = current ? '#d8b466'
            : revealed ? '#b04a3c'             // ← 路径节点统一同色，不再用偏色 #7a3128
            : '#3a3a3a';
          const textColor = current ? '#fff'
            : revealed ? '#b04a3c'              // ← 文字也用同色
            : '#5a5a52';
          const nodeOpacity = current ? 1
            : onCurPath ? 1                     // 本次结局路径节点 = 全亮
            : onPastPath ? 0.4                  // 其它已达成结局路径节点 = 同色淡显
            : 0.5;

          return (
            <g
              key={n.id}
              onClick={ev => { ev.stopPropagation(); setSelectedId(n.id); }}
              style={{ cursor: 'pointer' }}
              opacity={nodeOpacity}
            >
              <rect
                x={n.x} y={n.y}
                width={NODE_W} height={h}
                fill={fill}
                stroke={stroke}
                strokeWidth={current ? 2 : (isEnding ? 1.4 : 1)}
                rx={isEnding ? h / 2 : 3}
                filter={current ? 'url(#glow)' : undefined}
              />
              {/* 选中外环 */}
              {isSelected && !current && (
                <rect
                  x={n.x - 3} y={n.y - 3}
                  width={NODE_W + 6} height={h + 6}
                  fill="none"
                  stroke="#b5a07a"
                  strokeWidth={1}
                  opacity={0.7}
                  rx={isEnding ? (h + 6) / 2 : 5}
                  strokeDasharray="2 2"
                />
              )}
              <text
                x={n.x + NODE_W / 2} y={n.y + h / 2 + 4}
                textAnchor="middle"
                fontSize={isEnding ? 11.5 : 11}
                fill={textColor}
                fontFamily="'Noto Serif SC', serif"
                style={{
                  letterSpacing: '0.05em',
                  pointerEvents: 'none',
                  fontWeight: isEnding ? 500 : 400
                }}
              >
                {maskText(n.label, revealed)}
              </text>
              {current && (
                <text
                  x={n.x + NODE_W + 8} y={n.y + h / 2 + 5}
                  fontSize={16}
                  fill="#d8b466"
                  style={{ pointerEvents: 'none' }}
                >★</text>
              )}
            </g>
          );
        })}
      </svg>

      {/* 详情卡片 — 按 nodeTier 传递状态 */}
      <NodeDetailCard
        node={selected}
        isCurrentEnding={!!(selected && nodeTier(selected) === 'currentEnding')}
        isCurrentVisited={!!(selected && nodeTier(selected) === 'currentPath')}
        isLifetimeOnly={!!(selected && nodeTier(selected) === 'pastPath')}
      />
    </div>
  );
};

// ── 详情卡片 ──

const NodeDetailCard: React.FC<{
  node: BranchNode | null;
  isCurrentEnding: boolean;
  isCurrentVisited: boolean;
  isLifetimeOnly: boolean;
}> = ({ node, isCurrentEnding, isCurrentVisited, isLifetimeOnly }) => {
  if (!node) {
    return (
      <div style={cardPlaceholder}>
        点击图中任意节点查看详情
      </div>
    );
  }
  const accent = isCurrentEnding ? '#d8b466'
    : isCurrentVisited ? '#b04a3c'
    : isLifetimeOnly ? '#b04a3c'   // 同色，靠 opacity 区分
    : '#5a5a52';
  // 本局走过 / 历次走过 / 本次结局 → 任何"走过"都揭示文字；只有未走过用 10*
  const reveal = isCurrentEnding || isCurrentVisited || isLifetimeOnly;
  const mask = (text: string | undefined): string => {
    if (!text) return '';
    return reveal ? text : '**********';
  };
  const statusLabel = isCurrentEnding ? '· 本次结局'
    : isCurrentVisited ? '· 本次结局路径'
    : isLifetimeOnly ? '· 其它已达成结局路径'
    : '· 未达成';
  return (
    <div style={{ ...cardWrap, borderColor: accent + '88' }}>
      <div style={{ ...cardHeader, color: accent }}>
        {isCurrentEnding && <span style={{ marginRight: 8 }}>★</span>}
        {mask(node.label)}
        <span style={cardStatus}>{statusLabel}</span>
      </div>
      <p style={cardDesc}>{mask(node.description)}</p>
      {node.trigger && (
        <div style={cardField}>
          <span style={cardFieldLabel}>触发条件</span>
          <span style={cardFieldText}>{mask(node.trigger)}</span>
        </div>
      )}
      {node.result && (
        <div style={cardField}>
          <span style={cardFieldLabel}>结果</span>
          <span style={cardFieldText}>{mask(node.result)}</span>
        </div>
      )}
    </div>
  );
};

// ============ 样式 ============

const wrap: React.CSSProperties = {
  marginTop: 36,
  padding: '24px 28px 20px',
  border: '1px solid rgba(138,133,120,0.25)',
  background: 'rgba(10,10,11,0.55)',
  maxWidth: 900,
  width: '100%',
  boxSizing: 'border-box'
};

const titleStyle: React.CSSProperties = {
  margin: '0 0 6px',
  fontSize: 14,
  color: '#b5a07a',
  letterSpacing: '0.4em',
  textAlign: 'center',
  fontWeight: 400
};

const legend: React.CSSProperties = {
  margin: '0 0 18px',
  fontSize: 11,
  color: '#8a8578',
  letterSpacing: '0.1em',
  textAlign: 'center'
};

const cardPlaceholder: React.CSSProperties = {
  marginTop: 16,
  padding: '14px 18px',
  border: '1px dashed rgba(138,133,120,0.3)',
  fontSize: 12,
  color: '#5a5a52',
  letterSpacing: '0.15em',
  textAlign: 'center'
};

const cardWrap: React.CSSProperties = {
  marginTop: 16,
  padding: '16px 22px',
  border: '1px solid',
  background: 'rgba(18,18,21,0.92)',
  textAlign: 'left'
};

const cardHeader: React.CSSProperties = {
  fontSize: 15,
  letterSpacing: '0.15em',
  marginBottom: 10,
  fontWeight: 500
};

const cardStatus: React.CSSProperties = {
  fontSize: 11,
  marginLeft: 10,
  opacity: 0.65,
  letterSpacing: '0.1em',
  fontWeight: 400
};

const cardDesc: React.CSSProperties = {
  margin: '0 0 10px',
  fontSize: 13,
  lineHeight: 1.85,
  color: '#d8d4c8',
  letterSpacing: '0.04em'
};

const cardField: React.CSSProperties = {
  marginTop: 6,
  fontSize: 12,
  lineHeight: 1.8,
  display: 'flex',
  gap: 10,
  flexWrap: 'wrap'
};

const cardFieldLabel: React.CSSProperties = {
  color: '#8a8578',
  letterSpacing: '0.2em',
  minWidth: 64,
  fontSize: 11
};

const cardFieldText: React.CSSProperties = {
  color: '#d8d4c8',
  flex: 1,
  letterSpacing: '0.04em'
};
