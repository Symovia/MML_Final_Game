import React, { useEffect, useState } from 'react';
import type { Locale } from '@/i18n/strings';

// `**xxx**` 标记 → 渲染时变成红色加粗的执念点缀色
const ACT_ONE: string[] = [
  '你叫沈渡。你的妻子**林晚棠**得了癌症，你日日不辞辛苦陪伴着，终于有一天，你在过度劳累中倒下。',
  '等你再睁眼，仿佛灵魂出窍。你看到医生推着你去抢救，自己却如一个鬼魂漂浮在空中。走廊慢慢变成灰蒙蒙的路，人也变成鬼影。你追着推自己肉身的医生，来到抢救室的门口——你推开那扇门，不是手术台，是黄泉路。',
  '你得逃出去。你老婆还在病房等你。'
];

const ACT_TWO: string[] = [
  '这里不是手术台，是黄泉路。',
  '往前走，是一个泛着幽光的大门，门上写着"转生门"。',
  '一个士兵说道："在这的鬼魂都听着，你们已经死了，不要再去留恋过去了。午夜 **12:00** 前请前往转生门重新投胎，那里有新的人生等着你们——如果不来，就等着被无常大人禁锢灵魂吧。"',
  '现在是 11:30。',
  '你意识到这一切不能这么结束。你深爱的妻子**林晚棠**还在等着你。'
];

const ACT_ONE_EN: string[] = [
  'Your name is Shen Du. Your wife **Lin Wantang** was diagnosed with cancer. Day after day, you stayed beside her until one day your own body gave out from exhaustion.',
  'When you open your eyes again, it is as if your soul has slipped out of its shell. You see doctors pushing your body toward emergency care while you float above them like a ghost. The hospital corridor slowly becomes a grey, dust-covered road; the living blur into shadows. You follow the doctors to the doors of the resuscitation room, push them open, and find not an operating room, but Huangquan Road.',
  'You have to get out. Your wife is still waiting in the ward.'
];

const ACT_TWO_EN: string[] = [
  'This is not the operating room. This is Huangquan Road.',
  'Ahead stands a great gate lit by a dim glow. Its lintel reads: Gate of Rebirth.',
  'A sentry says, "All souls here must listen: you are dead. Do not cling to what has passed. Before **12:00**, go through the Gate of Rebirth and be born again. If you do not, Lord Wuchang will come to seize your soul."',
  'It is now 11:30.',
  'You understand that this cannot end here. Your beloved wife **Lin Wantang** is still waiting.'
];

// 把 `**xxx**` 转成红色加粗 span
function renderEmphasis(text: string): React.ReactNode {
  const parts = text.split(/\*\*([^*]+)\*\*/g);
  return parts.map((part, i) =>
    i % 2 === 1
      ? <span key={i} style={{ color: '#b04a3c', fontWeight: 600 }}>{part}</span>
      : part
  );
}

const FADE_STEP_MS = 1600;

export const Prologue: React.FC<{ locale: Locale; onContinue: () => void }> = ({ locale, onContinue }) => {
  const [act, setAct] = useState<1 | 2>(1);
  const [visible, setVisible] = useState(0);

  const paragraphs = locale === 'en'
    ? (act === 1 ? ACT_ONE_EN : ACT_TWO_EN)
    : (act === 1 ? ACT_ONE : ACT_TWO);
  const allShown = visible >= paragraphs.length;
  const pushDoorText = locale === 'en' ? 'Push open that door' : '推开那扇门';
  const beginText = locale === 'en' ? 'I have to find a way back to the living world.' : '我要找到重返阳间的方法！';
  const skipText = locale === 'en' ? 'Click / Space to advance' : '点击 / 空格 跳过';

  useEffect(() => {
    if (visible >= paragraphs.length) return;
    const t = setTimeout(() => setVisible(v => v + 1), visible === 0 ? 400 : FADE_STEP_MS);
    return () => clearTimeout(t);
  }, [visible, paragraphs.length]);

  // 切到 Act 2：visible 和 act 必须同帧更新，否则 Act 2 前几段会闪一下、按钮也会闪
  const advanceToActTwo = () => {
    setVisible(0);
    setAct(2);
  };

  // 玩家点一下 / 按一下空格 → 推进一段（不再一次跳到底）
  const advanceOne = () => {
    setVisible(v => Math.min(v + 1, paragraphs.length));
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        if (!allShown) { advanceOne(); return; }
        if (act === 1) advanceToActTwo();
        else onContinue();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [allShown, act, paragraphs.length, onContinue]);

  const isClockLine = (line: string) => /^(现在是|It is now)\s*11:30/.test(line);

  return (
    <div
      onClick={() => { if (!allShown) advanceOne(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'var(--void)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '8vh 10vw',
        cursor: allShown ? 'default' : 'pointer'
      }}
    >
      <div style={{ maxWidth: 740, width: '100%' }}>
        {paragraphs.map((p, i) => (
          <p
            key={`${act}-${i}`}
            style={{
              fontSize: isClockLine(p) ? 22 : 18,
              lineHeight: 2,
              color: isClockLine(p) ? '#b5a07a' : 'var(--text-primary)',
              letterSpacing: isClockLine(p) ? '0.4em' : '0.05em',
              textAlign: isClockLine(p) ? 'center' : 'left',
              marginBottom: 28,
              opacity: i < visible ? 1 : 0,
              transform: i < visible ? 'translateY(0)' : 'translateY(8px)',
              transition: 'opacity 1.4s ease-out, transform 1.4s ease-out'
            }}
          >
            {renderEmphasis(p)}
          </p>
        ))}
      </div>

      <div style={{ marginTop: 40, minHeight: 48 }}>
        {allShown ? (
          act === 1 ? (
            <button onClick={advanceToActTwo} style={btnStyle}>{pushDoorText}</button>
          ) : (
            <button onClick={onContinue} style={btnStyle}>{beginText}</button>
          )
        ) : (
          <div style={{ fontSize: 11, color: 'var(--text-faint)', letterSpacing: '0.3em' }}>
            {skipText}
          </div>
        )}
      </div>

      <style>{`
        @keyframes prologueBtnIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

const btnStyle: React.CSSProperties = {
  background: 'transparent',
  color: 'var(--text-accent)',
  border: '1px solid var(--text-accent)',
  padding: '10px 32px',
  fontSize: 14,
  letterSpacing: '0.4em',
  fontFamily: 'inherit',
  cursor: 'pointer',
  opacity: 0,
  animation: 'prologueBtnIn 1.2s ease-out forwards'
};
