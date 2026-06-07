import React from 'react';
import { useMetaStore } from '@/state/Meta';
import { useSettingsStore } from '@/state/Settings';

export const SettingsPanel: React.FC<{ onClose: () => void; onResetGame: () => void }> = ({ onClose, onResetGame }) => {
  const reduceHorror = useMetaStore(s => s.reduceHorror);
  const setReduceHorror = useMetaStore(s => s.setReduceHorror);
  const ttsEnabled = useSettingsStore(s => s.ttsEnabled);
  const ttsEndpoint = useSettingsStore(s => s.ttsEndpoint);
  const bgmEnabled = useSettingsStore(s => s.bgmEnabled);
  const bgmEndpoint = useSettingsStore(s => s.bgmEndpoint);
  const setTtsEnabled = useSettingsStore(s => s.setTtsEnabled);
  const setTtsEndpoint = useSettingsStore(s => s.setTtsEndpoint);
  const setBgmEnabled = useSettingsStore(s => s.setBgmEnabled);
  const setBgmEndpoint = useSettingsStore(s => s.setBgmEndpoint);

  return (
    <div style={backdrop} onClick={onClose}>
      <div style={panel} onClick={e => e.stopPropagation()}>
        <header style={header}>
          <h2 style={title}>设 置</h2>
          <button style={closeBtn} onClick={onClose}>× 关闭</button>
        </header>

        {/* 减少恐怖元素 —— 勾选项，暂不接入逻辑 */}
        <label style={row}>
          <input
            type="checkbox"
            checked={reduceHorror}
            onChange={e => setReduceHorror(e.target.checked)}
            style={checkbox}
          />
          <span style={rowLabel}>减少恐怖元素</span>
        </label>
        <p style={hint}>降低游戏中的恐怖/惊吓表现（音效、画面）。</p>

        <hr style={divider} />

        <label style={row}>
          <input
            type="checkbox"
            checked={ttsEnabled}
            onChange={e => setTtsEnabled(e.target.checked)}
            style={checkbox}
          />
          <span style={rowLabel}>角色语音</span>
        </label>
        <p style={hint}>NPC 输出文字后，异步调用本机 CosyVoice3 服务播放对应音色。</p>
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
          <span style={rowLabel}>背景音乐</span>
        </label>
        <p style={hint}>按场景调用 Adaptive BGM Lab 生成 MIDI 结构，并在浏览器内循环播放。</p>
        <input
          value={bgmEndpoint}
          onChange={e => setBgmEndpoint(e.target.value)}
          placeholder="http://127.0.0.1:8765"
          style={textInput}
        />

        <hr style={divider} />

        {/* 重置游戏 —— 真正的全清 */}
        <div style={row}>
          <button style={resetBtn} onClick={onResetGame}>重 置 游 戏</button>
        </div>
        <p style={hint}>
          清空所有进度：NPC 彻底失忆、剧情流程图重置、已达成结局清零。
          <br />（与「开始新一轮」不同——新一轮会保留 NPC 记忆和已达成结局。）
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
  margin: 0, fontWeight: 400, fontSize: 20, letterSpacing: '0.5em', color: '#b5a07a'
};

const closeBtn: React.CSSProperties = {
  background: 'transparent', color: '#9aa7a8',
  border: '1px solid rgba(154,167,168,0.4)',
  padding: '4px 14px', cursor: 'pointer',
  fontFamily: 'inherit', fontSize: 12, letterSpacing: '0.2em'
};

const row: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginTop: 6
};

const checkbox: React.CSSProperties = {
  width: 16, height: 16, accentColor: '#b04a3c', cursor: 'pointer'
};

const rowLabel: React.CSSProperties = {
  fontSize: 15, color: '#d8d4c8', letterSpacing: '0.1em'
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
  fontFamily: 'inherit', fontSize: 14, letterSpacing: '0.3em'
};
