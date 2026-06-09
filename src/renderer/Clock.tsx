import React, { useEffect, useState } from 'react';
import { STRINGS } from '@/i18n/strings';
import { useGameStore } from '@/state/Game';
import { useSettingsStore } from '@/state/Settings';

const START_SECONDS = (11 * 60 + 30) * 60;   // 测试期：从 11:30 开始
const END_SECONDS = 12 * 60 * 60;            // 12:00:00 封顶

export const Clock: React.FC = () => {
  const startedAt = useGameStore(s => s.clockStartedAt);
  const locale = useSettingsStore(s => s.locale);
  const [, setTick] = useState(0);
  const S = STRINGS[locale];
  useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  if (!startedAt) return null;

  const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
  const cur = Math.min(START_SECONDS + elapsedSec, END_SECONDS);
  const hh = Math.floor(cur / 3600);
  const mm = Math.floor((cur % 3600) / 60);
  const ss = cur % 60;
  const display = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;

  const isDeadline = cur >= END_SECONDS;

  return (
    <div style={{
      ...wrap,
      color: isDeadline ? '#b04a3c' : '#b5a07a',
      borderColor: isDeadline ? 'rgba(176,74,60,0.7)' : 'rgba(181,160,122,0.5)'
    }}>
      <span style={tagStyle}>{isDeadline ? S.pastNoon : S.currentTime}</span>
      <span style={timeStyle}>{display}</span>
    </div>
  );
};

const wrap: React.CSSProperties = {
  position: 'fixed',
  top: 16,
  right: 18,
  zIndex: 5500,
  background: 'rgba(10,10,11,0.92)',
  border: '1px solid',
  padding: '8px 14px',
  fontFamily: 'inherit',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  minWidth: 128,
  pointerEvents: 'none'
};

const tagStyle: React.CSSProperties = {
  fontSize: 9,
  letterSpacing: '0.4em',
  opacity: 0.5,
  marginBottom: 2
};

const timeStyle: React.CSSProperties = {
  fontSize: 22,
  letterSpacing: '0.15em',
  fontFamily: 'monospace',
  fontWeight: 500
};
