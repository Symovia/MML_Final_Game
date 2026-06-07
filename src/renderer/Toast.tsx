import React from 'react';
import { useToastStore } from '@/state/Toast';

const colorByVariant: Record<string, string> = {
  clue:        '#b5a07a',
  item:        '#8a6a3a',
  system:      '#9aa7a8',
  achievement: '#e0a23a'   // 金橙，区别于线索
};

const dotByVariant: Record<string, string> = {
  achievement: '✦'
};

export const ToastHost: React.FC = () => {
  const queue = useToastStore(s => s.queue);
  return (
    <div style={hostStyle}>
      {queue.map(t => {
        const variant = t.variant ?? 'system';
        const accent = colorByVariant[variant];
        const isAchievement = variant === 'achievement';
        const mark = dotByVariant[variant] ?? '◆';
        return (
          <div
            key={t.id}
            style={{
              ...toastStyle,
              color: accent,
              borderColor: accent + (isAchievement ? 'cc' : '99'),
              boxShadow: isAchievement ? `0 0 12px ${accent}44` : undefined,
              fontSize: isAchievement ? 14 : 13,
              letterSpacing: isAchievement ? '0.18em' : '0.12em'
            }}
          >
            <span style={dot}>{mark}</span>
            <span>{t.text}</span>
          </div>
        );
      })}
    </div>
  );
};

const hostStyle: React.CSSProperties = {
  position: 'fixed',
  top: 160,            // 给上方的时钟 + 任务条让出位置
  right: 18,
  zIndex: 5000,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  pointerEvents: 'none'
};

const toastStyle: React.CSSProperties = {
  background: 'rgba(10,10,11,0.92)',
  border: '1px solid',
  padding: '8px 16px',
  fontSize: 13,
  letterSpacing: '0.12em',
  fontFamily: 'inherit',
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  animation: 'toastIn 0.35s ease-out forwards, toastOut 0.4s ease-in 2.4s forwards',
  opacity: 0
};

const dot: React.CSSProperties = { fontSize: 10, opacity: 0.7 };

if (typeof document !== 'undefined' && !document.getElementById('toast-kf')) {
  const s = document.createElement('style');
  s.id = 'toast-kf';
  s.textContent = `
    @keyframes toastIn { from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: translateX(0); } }
    @keyframes toastOut { from { opacity: 1; } to { opacity: 0; transform: translateX(20px); } }
  `;
  document.head.appendChild(s);
}
