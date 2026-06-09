import React from 'react';
import { useNotebookStore } from '@/state/Notebook';
import { useSettingsStore } from '@/state/Settings';

export const NotebookPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const entries = useNotebookStore(s => s.entries);
  const locale = useSettingsStore(s => s.locale);
  const sorted = [...entries].sort((a, b) => a.addedAt - b.addedAt);
  const text = locale === 'en'
    ? {
        title: 'Notebook',
        close: '× Close',
        empty: '(The notebook is still empty. Talk with the souls nearby; important things you hear will be recorded here.)',
        separator: ':'
      }
    : {
        title: '笔 记 本',
        close: '× 合上',
        empty: '（本子还是空的。多和那几位魂聊聊，听到要紧的话会自动记下来。）',
        separator: '：'
      };

  return (
    <div style={backdrop} onClick={onClose}>
      <div style={panel} onClick={e => e.stopPropagation()}>
        <header style={header}>
          <h2 style={title}>{text.title}</h2>
          <button style={closeBtn} onClick={onClose}>{text.close}</button>
        </header>

        {sorted.length === 0 && (
          <div style={emptyHint}>
            {text.empty}
          </div>
        )}

        {sorted.map((item, idx) => (
          <div key={item.id} style={clueLine}>
            <span style={clueIndex}>{String(idx + 1).padStart(2, '0')}</span>
            <div style={clueBody}>
              <span style={clueSource}>{item.source}{text.separator}</span>
              <span style={clueText}>"{item.summary}"</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const backdrop: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 4000,
  background: 'rgba(10,10,11,0.75)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: '6vh 4vw'
};
const panel: React.CSSProperties = {
  background: '#121215',
  border: '1px solid rgba(181,160,122,0.35)',
  maxWidth: 720, width: '100%', maxHeight: '85vh',
  padding: '28px 36px',
  overflowY: 'auto',
  fontFamily: 'inherit', color: '#d8d4c8'
};
const header: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  borderBottom: '1px solid rgba(138,133,120,0.25)',
  paddingBottom: 12, marginBottom: 18
};
const title: React.CSSProperties = {
  margin: 0, fontWeight: 400, fontSize: 22, letterSpacing: '0.5em',
  color: '#b5a07a'
};
const closeBtn: React.CSSProperties = {
  background: 'transparent', color: '#9aa7a8',
  border: '1px solid rgba(154,167,168,0.4)',
  padding: '4px 14px', cursor: 'pointer',
  fontFamily: 'inherit', fontSize: 12, letterSpacing: '0.2em'
};
const emptyHint: React.CSSProperties = {
  fontSize: 13, opacity: 0.5, textAlign: 'center',
  padding: '40px 0', lineHeight: 1.9
};
const clueLine: React.CSSProperties = {
  display: 'flex', alignItems: 'flex-start', gap: 14,
  padding: '12px 0',
  borderBottom: '1px dashed rgba(138,133,120,0.15)'
};
const clueIndex: React.CSSProperties = {
  flexShrink: 0, fontSize: 11, color: '#8a8578',
  letterSpacing: '0.1em', fontFamily: 'monospace', paddingTop: 2
};
const clueBody: React.CSSProperties = { fontSize: 13, lineHeight: 1.95, color: '#d8d4c8' };
const clueSource: React.CSSProperties = { color: '#b5a07a', marginRight: 4 };
const clueText: React.CSSProperties = { fontStyle: 'italic', opacity: 0.92 };
