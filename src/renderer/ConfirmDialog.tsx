import React from 'react';
import { useConfirmStore } from '@/state/Confirm';
import { useSettingsStore } from '@/state/Settings';
import { STRINGS } from '@/i18n/strings';

export const ConfirmDialog: React.FC = () => {
  const pending = useConfirmStore(s => s.pending);
  const resolve = useConfirmStore(s => s.resolve);
  const locale = useSettingsStore(s => s.locale);
  const S = STRINGS[locale];
  if (!pending) return null;

  return (
    <div style={backdrop} onClick={() => resolve(false)}>
      <div style={card} onClick={e => e.stopPropagation()}>
        <p style={textStyle}>{pending.text}</p>
        <div style={buttonRow}>
          <button onClick={() => resolve(true)}  style={yesBtn}>{S.yes}</button>
          <button onClick={() => resolve(false)} style={noBtn}>{S.no}</button>
        </div>
      </div>
    </div>
  );
};

const backdrop: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 8500,
  background: 'rgba(10,10,11,0.75)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: '6vh 4vw'
};

const card: React.CSSProperties = {
  background: '#121215',
  border: '1px solid rgba(176,74,60,0.5)',
  maxWidth: 420, width: '100%',
  padding: '32px 36px',
  color: '#d8d4c8',
  fontFamily: 'inherit',
  textAlign: 'center'
};

const textStyle: React.CSSProperties = {
  margin: '0 0 28px',
  fontSize: 16,
  lineHeight: 1.9,
  letterSpacing: '0.15em',
  color: '#d8d4c8'
};

const buttonRow: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'center',
  gap: 20
};

const baseBtn: React.CSSProperties = {
  background: 'transparent',
  padding: '8px 36px',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 14,
  letterSpacing: '0.12em'
};

const yesBtn: React.CSSProperties = {
  ...baseBtn,
  color: '#b04a3c',
  border: '1px solid rgba(176,74,60,0.6)'
};

const noBtn: React.CSSProperties = {
  ...baseBtn,
  color: '#9aa7a8',
  border: '1px solid rgba(154,167,168,0.4)'
};
