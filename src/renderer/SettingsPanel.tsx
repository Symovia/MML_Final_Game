import React from 'react';
import { STRINGS } from '@/i18n/strings';
import { useMetaStore } from '@/state/Meta';
import { useSettingsStore } from '@/state/Settings';

export const SettingsPanel: React.FC<{ onClose: () => void; onResetGame: () => void }> = ({ onClose, onResetGame }) => {
  const reduceHorror = useMetaStore(s => s.reduceHorror);
  const setReduceHorror = useMetaStore(s => s.setReduceHorror);
  const ttsEnabled = useSettingsStore(s => s.ttsEnabled);
  const ttsEndpoint = useSettingsStore(s => s.ttsEndpoint);
  const bgmEnabled = useSettingsStore(s => s.bgmEnabled);
  const bgmEndpoint = useSettingsStore(s => s.bgmEndpoint);
  const locale = useSettingsStore(s => s.locale);
  const setTtsEnabled = useSettingsStore(s => s.setTtsEnabled);
  const setTtsEndpoint = useSettingsStore(s => s.setTtsEndpoint);
  const setBgmEnabled = useSettingsStore(s => s.setBgmEnabled);
  const setBgmEndpoint = useSettingsStore(s => s.setBgmEndpoint);
  const setLocale = useSettingsStore(s => s.setLocale);
  const S = STRINGS[locale];

  return (
    <div style={backdrop} onClick={onClose}>
      <div style={panel} onClick={e => e.stopPropagation()}>
        <header style={header}>
          <h2 style={title}>{S.settingsTitle}</h2>
          <button style={closeBtn} onClick={onClose}>{S.close}</button>
        </header>

        <div style={sectionLabel}>{S.locale}</div>
        <div style={segmented}>
          <button
            type="button"
            onClick={() => setLocale('zh')}
            style={{ ...segmentBtn, ...(locale === 'zh' ? segmentBtnActive : undefined) }}
          >
            {S.localeZh}
          </button>
          <button
            type="button"
            onClick={() => setLocale('en')}
            style={{ ...segmentBtn, ...(locale === 'en' ? segmentBtnActive : undefined) }}
          >
            {S.localeEn}
          </button>
        </div>

        <hr style={divider} />

        <label style={row}>
          <input
            type="checkbox"
            checked={reduceHorror}
            onChange={e => setReduceHorror(e.target.checked)}
            style={checkbox}
          />
          <span style={rowLabel}>{S.reduceHorror}</span>
        </label>
        <p style={hint}>{S.reduceHorrorHint}</p>

        <hr style={divider} />

        <label style={row}>
          <input
            type="checkbox"
            checked={ttsEnabled}
            onChange={e => setTtsEnabled(e.target.checked)}
            style={checkbox}
          />
          <span style={rowLabel}>{S.tts}</span>
        </label>
        <p style={hint}>{S.ttsHint}</p>
        <input
          value={ttsEndpoint}
          onChange={e => setTtsEndpoint(e.target.value)}
          placeholder="http://127.0.0.1:7861"
          style={textInput}
        />

        <hr style={divider} />

        <label style={row}>
          <input
            type="checkbox"
            checked={bgmEnabled}
            onChange={e => setBgmEnabled(e.target.checked)}
            style={checkbox}
          />
          <span style={rowLabel}>{S.bgm}</span>
        </label>
        <p style={hint}>{S.bgmHint}</p>
        <input
          value={bgmEndpoint}
          onChange={e => setBgmEndpoint(e.target.value)}
          placeholder="http://127.0.0.1:8765"
          style={textInput}
        />

        <hr style={divider} />

        <div style={row}>
          <button style={resetBtn} onClick={onResetGame}>{S.resetGame}</button>
        </div>
        <p style={hint}>
          {S.resetHintLine1}
          <br />{S.resetHintLine2}
        </p>
      </div>
    </div>
  );
};

const backdrop: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 7000,
  background: 'rgba(10,10,11,0.75)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: '6vh 4vw'
};

const panel: React.CSSProperties = {
  background: '#121215',
  border: '1px solid rgba(138,133,120,0.35)',
  maxWidth: 460, width: '100%',
  padding: '28px 32px',
  color: '#d8d4c8',
  fontFamily: 'inherit'
};

const header: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  borderBottom: '1px solid rgba(138,133,120,0.25)',
  paddingBottom: 12, marginBottom: 20
};

const title: React.CSSProperties = {
  margin: 0, fontWeight: 400, fontSize: 20, letterSpacing: '0.2em', color: '#b5a07a'
};

const closeBtn: React.CSSProperties = {
  background: 'transparent', color: '#9aa7a8',
  border: '1px solid rgba(154,167,168,0.4)',
  padding: '4px 14px', cursor: 'pointer',
  fontFamily: 'inherit', fontSize: 12, letterSpacing: '0.08em'
};

const row: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 6
};

const checkbox: React.CSSProperties = {
  width: 16, height: 16, accentColor: '#b04a3c', cursor: 'pointer'
};

const rowLabel: React.CSSProperties = {
  fontSize: 15, color: '#d8d4c8', letterSpacing: '0.04em'
};

const sectionLabel: React.CSSProperties = {
  fontSize: 13,
  color: '#8a8578',
  letterSpacing: '0.16em',
  marginBottom: 10
};

const segmented: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 8,
  width: '100%'
};

const segmentBtn: React.CSSProperties = {
  height: 34,
  background: 'transparent',
  color: '#9aa7a8',
  border: '1px solid rgba(154,167,168,0.35)',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: '0.08em'
};

const segmentBtnActive: React.CSSProperties = {
  color: '#d8b466',
  borderColor: 'rgba(216,180,102,0.65)',
  background: 'rgba(216,180,102,0.08)'
};

const hint: React.CSSProperties = {
  margin: '6px 0 0 26px', fontSize: 12, color: '#8a8578', lineHeight: 1.8, letterSpacing: '0.03em'
};

const textInput: React.CSSProperties = {
  width: 'calc(100% - 26px)',
  margin: '10px 0 0 26px',
  padding: '9px 12px',
  background: 'rgba(20, 22, 26, 0.65)',
  color: '#d8d4c8',
  border: '1px solid rgba(138,133,120,0.25)',
  outline: 'none',
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: 0
};

const divider: React.CSSProperties = {
  border: 'none', borderTop: '1px solid rgba(138,133,120,0.2)', margin: '22px 0 16px'
};

const resetBtn: React.CSSProperties = {
  background: 'transparent', color: '#b04a3c',
  border: '1px solid rgba(176,74,60,0.6)',
  padding: '8px 28px', cursor: 'pointer',
  fontFamily: 'inherit', fontSize: 14, letterSpacing: '0.08em'
};
