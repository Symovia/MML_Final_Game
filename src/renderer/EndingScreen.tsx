import React, { useEffect, useRef, useState } from 'react';
import { BranchGraph } from './BranchGraph';
import { ACHIEVEMENT_CATALOG, useAchievementStore } from '@/state/Achievements';

export interface EndingData {
  id: string;
  title: string;
  subtitle: string;
  paragraphs: string[];
}

// 时间到 12:00 被哨兵强制带走的前奏 —— 拼到结局 1 / 2 的开头
export const SENTRY_PRELUDE_SOLO: string[] = [
  '你听见深处响了一声钟。只一声。',
  '雾里慢慢站起来一排没有脸的影子——灰甲、灰矛、灰袍的兜帽。',
  '你想后退。腿不动。',
  '两个哨兵架住你的胳膊。冷得像缸里的水。',
  '你被半拖半拽地往主道更深处走。',
  '路上经过你聊过的那些魂——',
  '老乞丐抬眼看你一下，又低头。',
  '卖花婆把一朵纸花放在地上。',
  '小圆没看你，仍在地上数她的"正"字。',
  '你想喊一声。没喊出来。',
  '——',
  '往生门已经在那里了。',
  '你被推到门前。'
];

export const SENTRY_PRELUDE_WITH_WIFE: string[] = [
  '你听见深处响了一声钟。只一声。',
  '雾里慢慢站起来一排没有脸的影子——灰甲、灰矛、灰袍的兜帽。',
  '你下意识把妻子挡在身后。没用。',
  '四只灰色的手分别架住了你们俩。冷得像缸里的水。',
  '她没挣扎。',
  '你转头看她——她朝你笑了一下，眼神里有什么你看不懂的东西。',
  '你们被半拖半拽地往主道深处走。',
  '哨兵的脚步极稳。雾在你们身后合上。',
  '——',
  '往生门已经在那里了。',
  '你和她被推到门前。'
];

export const ENDINGS: Record<string, EndingData> = {
  one: {
    id: 'one',
    title: '结局一 · 独自轮回',
    subtitle: '——他始终没找到她，先一步踏入下一世。',
    paragraphs: [
      '你站在往生门前。',
      '风没有，光没有，连脚步声也没有。',
      '你回头看你走过的这条灰路——长得像一辈子，又像只是一瞬。',
      '路上没有她。',
      '你这一路上问过的所有魂——都没人见过她。',
      '你已经不知道她是不是也在这条路上的某一个角落，也在找你。',
      '',
      '"晚棠。"你轻声叫了一声。',
      '雾把这两个字吃掉了。',
      '',
      '你这辈子答应过她——"什么都可以等。你不能。"',
      '你做到了那么久。',
      '可你最后还是先走了一步。',
      '是你倒在陪护床上的。是你心脏先停的。是你这次没能撑住的。',
      '',
      '你想，如果她现在还在阳间——',
      '她会孤零零地醒来，伸手去摸床边那个再也不响的呼吸。',
      '她会一个人吃药。一个人打针。',
      '一个人坐在病房窗边，等谁也不会再来。',
      '',
      '你对不起她。',
      '你对她说过的"我陪你"，到头来是你提前撤了。',
      '',
      '你抬手摸了摸自己的脸。冰的。',
      '——',
      '你推门走了进去。',
      '门那头黑得没有尽头。',
      '你最后想的，是她笑起来眼角那一点细纹。',
      '你怕你下一世——会把那个细纹也忘掉。'
    ]
  },

  two: {
    id: 'two',
    title: '结局二 · 走向轮回 · 妻子被契约带走',
    subtitle: '——他直到最后一刻，都不知道她为他做了什么。',
    paragraphs: [
      '你牵着她的手，一起站在往生门前。',
      '"一起。"你说。',
      '她抬头看了你一眼。',
      '她笑了一下，那笑里有什么不太对——你这一瞬没看懂。',
      '你们一起踏出去——',
      '',
      '就在最后一刻，灰色从两侧的雾里凝出来。',
      '无常的手，落在了她的肩上。',
      '"她不能走这条路。"',
      '只一句。',
      '',
      '你的手还在握着她的。',
      '你感到她的指节一点点从你掌心里滑出去。',
      '"——晚棠？"',
      '你下意识把她往回拉。',
      '拉不动。',
      '她的整条手臂都在被往后退的雾吞掉。',
      '"老公，"她说，"先走。"',
      '"什么叫先走？！"',
      '你想扑过去抓她——你的脚已经不在地上了。往生门的引力把你往里拖。',
      '你听见自己在喊。',
      '你不知道自己在喊什么。',
      '你大概喊了她的名字。喊了一百遍。',
      '你大概喊了"无常你他妈把她还给我"。',
      '你大概也喊了"对不起"。你不知道为什么要说对不起。',
      '',
      '雾合上了。',
      '她的脸在雾里淡下去，先是轮廓，再是颜色，再是——什么也没了。',
      '只剩她最后那个笑。',
      '那个笑你后来想了一辈子，也没想明白她当时在笑什么。',
      '——',
      '门把你吸进去的时候，你的眼泪是横着飞的。',
      '你这辈子第一次哭得这么没出息。',
      '在妻子面前你从来没哭过。',
      '现在她不在了。',
      '',
      '你不知道，她从一开始就没打算和你一起走。',
      '你不知道，无常的手按上她肩的那一刻，她其实是松了一口气的。',
      '你不知道，她用永世的魂，换了你这一次回去的机会。',
      '',
      '你只知道——',
      '在你坠落的最后一秒，你听见她的声音很轻很轻地说了一句：',
      '"对不起。"',
      '',
      '你不知道她在跟你说什么对不起。',
      '你永远不会知道。'
    ]
  },

  three: {
    id: 'three',
    title: '结局三 · 偷渡失忆 · 妻已逝',
    subtitle: '——他用全部记忆换回一命，连她也一并忘了。',
    paragraphs: [
      '你点了头。',
      '偷渡客的碗递到你面前。"喝吧。"',
      '水黑得像缸里的水。',
      '你看见自己的脸在水面上晃了一下，然后——',
      '没有了。',
      '——',
      '你睁开眼的时候，是医院的天花板。',
      '护士走进来给你换药。她说你昏迷了三天。',
      '你想问她——但你不知道要问什么。',
      '你说不出"我"以外的任何名字。',
      '你不记得自己是谁的丈夫。',
      '你不记得自己等过谁。',
      '',
      '你在走廊上走了一阵，看到一间病房门口贴着一张白底黑字的告示：',
      '「林晚棠 已故」',
      '你愣了一下，盯着那四个字。',
      '你不认识她。',
      '',
      '你走开了。'
    ]
  },

  // 默认 = 凭船票路径。如果玩家是交发簪触发的 smuggler_remembered，
  // App.tsx 会替换成 ENDING_FOUR_HAIRPIN（见本文件末尾导出）。
  four: {
    id: 'four',
    title: '结局四 · 偷渡留忆 · 妻已逝',
    subtitle: '——他什么都记得。她不在了。',
    paragraphs: [
      '你把那张冷得发硬的船票递过去。',
      '偷渡客嗅了一下纸面，眯起眼。"……缸底的。是真的。"',
      '他把船票揣进袖里——这一次没有把那只黑水碗推过来。',
      '"你这趟，"他说，"省了。带凭证来的，三百年里也就几个。"',
      '他领你走上磨光的石头那条岔道尽头一条只有一人宽的雾路。',
      '雾散到一半，你听见——监护仪的声音。',
      '——',
      '你睁开眼。',
      '床头柜上还摆着你给她剥到一半的橘子。化验单还摊着。',
      '你下床，沿着熟悉的走廊走到她的病房。',
      '床还在。床单是新换的。',
      '"你妻子……"护士说不下去。',
      '你坐在那张她躺过的床边，很久。',
      '',
      '你什么都记得。',
      '她说"老公"的样子。她笑。她的手。',
      '她最后一次摸你冻疮的指节。',
      '',
      '你都记得。',
      '她不在了。',
      '你坐着。你不哭。',
      '你只是——都记得。'
    ]
  },

  five: {
    id: 'five',
    title: '结局五 · 偷渡带妻 · 无常抓走妻子',
    subtitle: '——他永远不知道，她从一开始就没打算跟他走。',
    paragraphs: [
      '偷渡客接过发簪，沉默了很久。',
      '"这趟，"他抬眼，"两个人。我送。"',
      '你扶着妻子的手，一起走向岔道。',
      '雾很厚。船的影子从雾里露出一个角。',
      '你们正要踏上去——',
      '灰从两侧的雾里立起来。',
      '是无常。',
      '他没看你。他只看她。',
      '"她的契，"他说，"还没结。"',
      '你妻子看了你一眼。她笑了一下。',
      '"老公，"她说，"先走。"',
      '她被往后拉。你伸手没抓住。',
      '船在动。雾在合。',
      '她最后的一句话，被雾吃掉了。',
      '——',
      '你睁开眼。是医院的天花板。',
      '监护仪规律地响。窗外天光很好。',
      '你以为她也回来了。',
      '你下床，沿着走廊走到她的病房——',
      '床是空的。床单已经收走。',
      '"你妻子……"护士说不下去。',
      '',
      '你坐下来。',
      '你不知道，她从来没真正打算和你一起走。',
      '你不知道，她早就把自己永世的魂换给了无常——',
      '只为换你的命。',
      '',
      '你以为，她至少有过一次想跟你走的念头。',
      '你不知道。',
      '你永远不会知道。'
    ]
  },

  six: {
    id: 'six',
    title: '结局六 · 化身无常',
    subtitle: '——以下一世，换她重返阳间。',
    paragraphs: [
      '你说了"我签"。',
      '无常没有点头。他只是抬手——一道极淡的灰光从他袖里溢出，往你和林晚棠身上漫过来。那是往生咒。',
      '你听见妻子的呼吸贴在你耳边。她没有挣扎。她说"老公"，声音轻得像一片纸。',
      '——',
      '你睁开眼。是医院的天花板。心电监护仪规律地响。',
      '你下床，沿着熟悉的走廊走到妻子的病房。她躺在那儿，脸色青白，眼睛慢慢睁开，看见你的瞬间——笑了。',
      '你扑过去把她抱住。你说了很多没头没尾的话。她只是点头，偶尔笑，伸手摸你冻疮还没好的指节。',
      '你说累了，她也累了。她在你怀里慢慢睡过去。',
      '心电监护仪的声音从匀齐的"哔——哔——"，慢慢拉长，慢慢稀疏，慢慢——',
      '——归零。',
      '',
      '你低头看她的脸。她笑着的。',
      '',
      '你心里清楚下一站去哪。'
    ]
  }
};

// 结局四 · 发簪变体：玩家**没拿船票**，靠把发簪交给偷渡客触发想起一切来豁免记忆
// （flags.smuggler_remembered === true 时由 App.tsx 替换默认版本）
export const ENDING_FOUR_HAIRPIN: EndingData = {
  id: 'four',
  title: '结局四 · 偷渡留忆 · 妻已逝',
  subtitle: '——他什么都记得。她不在了。',
  paragraphs: [
    '你把那支生锈的簪子递过去。簪头上一个"汐"字。',
    '偷渡客愣住了。商人那副笑慢慢从他脸上掉下来。',
    '他接过去，手抖了一下。沉默很久。',
    '他低头摩挲那支簪子，嘴里念了一个谁也没听清的名字。',
    '"——这一回，"他抬眼看你，眼眶湿的，"是我欠你的。"',
    '"你这趟，"他把碗收回去，"我不收记忆。"',
    '他领你走上磨光的石头那条岔道尽头一条只有一人宽的雾路。',
    '雾散到一半，你听见——监护仪的声音。',
    '——',
    '你睁开眼。',
    '床头柜上还摆着你给她剥到一半的橘子。化验单还摊着。',
    '你下床，沿着熟悉的走廊走到她的病房。',
    '床还在。床单是新换的。',
    '"你妻子……"护士说不下去。',
    '你坐在那张她躺过的床边，很久。',
    '',
    '你什么都记得。',
    '她说"老公"的样子。她笑。她的手。',
    '她最后一次摸你冻疮的指节。',
    '',
    '你都记得。',
    '她不在了。',
    '你坐着。你不哭。',
    '你只是——都记得。'
  ]
};

const FADE_STEP_MS = 1500;

export const EndingScreen: React.FC<{ data: EndingData; onRestart: () => void }> = ({ data, onRestart }) => {
  const [visible, setVisible] = useState(0);
  const allShown = visible >= data.paragraphs.length;
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (visible >= data.paragraphs.length) return;
    const t = setTimeout(() => setVisible(v => v + 1), visible === 0 ? 700 : FADE_STEP_MS);
    return () => clearTimeout(t);
  }, [visible, data.paragraphs.length]);

  // 挂载时强制滚到顶——避免某些浏览器记住上一次的滚动位置
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: 0 });
  }, []);

  return (
    <div
      ref={scrollRef}
      style={{
        position: 'fixed', inset: 0, zIndex: 9000,
        background: 'var(--void)',
        overflowY: 'auto',
        cursor: 'default'
      }}
      onClick={() => { if (!allShown) setVisible(data.paragraphs.length); }}
    >
      <div style={{
        minHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '8vh 8vw 12vh'
      }}>
        <div style={{ maxWidth: 720, width: '100%' }}>
          {/* 只渲染已淡入的段落——隐藏段不占 DOM 空间，页面才能从顶向下生长 */}
          {data.paragraphs.slice(0, visible).map((p, i) => (
            <p
              key={i}
              style={{
                fontSize: p === '——' ? 14 : 17,
                lineHeight: 2.1,
                color: p === '——' ? '#5a5a52' : 'var(--text-primary)',
                letterSpacing: '0.05em',
                marginBottom: p === '' ? 0 : 22,
                textAlign: p === '——' ? 'center' : 'left',
                animation: 'endingParaIn 1.6s ease-out'
              }}
            >
              {p}
            </p>
          ))}
        </div>

        {allShown && (
          <div
            style={{
              marginTop: 50,
              textAlign: 'center',
              opacity: 0,
              animation: 'endingTitleIn 2s ease-out 0.5s forwards',
              maxWidth: 820,
              width: '100%'
            }}
          >
            <div style={{ fontSize: 18, color: '#b04a3c', letterSpacing: '0.5em', marginBottom: 8 }}>
              {data.title}
            </div>
            <div style={{ fontSize: 12, color: '#8a8578', letterSpacing: '0.3em', marginBottom: 24 }}>
              {data.subtitle}
            </div>

            {/* 分支图：显示玩家走过的路径 + 6 个结局达成状态 */}
            <BranchGraph currentEnding={data.id} />

            {/* 成就栏：已解锁高亮，未解锁灰色。跨周目保留，硬重置才清。 */}
            <AchievementShowcase />

            <div style={{ marginTop: 36 }}>
              <button
                onClick={onRestart}
                style={{
                  background: 'transparent', color: 'var(--text-accent)',
                  border: '1px solid var(--text-accent)',
                  padding: '10px 36px',
                  fontFamily: 'inherit', fontSize: 13, letterSpacing: '0.4em',
                  cursor: 'pointer'
                }}
              >
                重 新 开 始
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes endingTitleIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes endingParaIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

// ───────── 成就栏 ─────────
// 列出所有注册在 ACHIEVEMENT_CATALOG 里的成就。
// 已解锁的高亮（金橙色 + ✦），未解锁的灰显（? + 暗淡描述）。
// 跨周目保留——软重置不清，硬重置才清。
const AchievementShowcase: React.FC = () => {
  const unlocked = useAchievementStore(s => s.unlocked);
  const catalog = Object.values(ACHIEVEMENT_CATALOG);
  const total = catalog.length;
  const got = catalog.filter(a => !!unlocked[a.id]).length;

  return (
    <div style={{ marginTop: 32, textAlign: 'left' }}>
      <div style={achievementHeader}>
        <span style={{ letterSpacing: '0.3em' }}>隐藏成就</span>
        <span style={{ fontSize: 11, opacity: 0.6, letterSpacing: '0.15em' }}>{got} / {total}</span>
      </div>
      <div style={achievementGrid}>
        {catalog.map(a => {
          const isUnlocked = !!unlocked[a.id];
          return (
            <div
              key={a.id}
              style={{
                ...achievementCard,
                color: isUnlocked ? '#e0a23a' : '#5a5750',
                borderColor: isUnlocked ? 'rgba(224,162,58,0.55)' : 'rgba(90,87,80,0.35)',
                boxShadow: isUnlocked ? '0 0 10px rgba(224,162,58,0.18)' : undefined,
                background: isUnlocked ? 'rgba(224,162,58,0.05)' : 'rgba(20,18,16,0.4)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 14 }}>{isUnlocked ? '✦' : '?'}</span>
                <strong style={{ fontSize: 13, letterSpacing: '0.18em' }}>
                  {isUnlocked ? a.title : '???'}
                </strong>
              </div>
              <div style={{
                fontSize: 12,
                lineHeight: 1.7,
                opacity: isUnlocked ? 0.85 : 0.55,
                letterSpacing: isUnlocked ? 'normal' : '0.3em'
              }}>
                {isUnlocked ? a.desc : '******'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const achievementHeader: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  color: '#b5a07a',
  fontSize: 13,
  paddingBottom: 8,
  marginBottom: 12,
  borderBottom: '1px solid rgba(181,160,122,0.25)'
};

const achievementGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  gap: 12
};

const achievementCard: React.CSSProperties = {
  padding: '12px 14px',
  border: '1px solid',
  transition: 'opacity 0.3s',
  textAlign: 'left'
};
