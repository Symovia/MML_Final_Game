import { create } from 'zustand';
import type { Locale } from '@/i18n/strings';

const LS_KEY = 'huangquan.settings';
const DEFAULT_LOCALE: Locale = 'zh';

export type ProviderId = 'openrouter' | 'deepseek' | 'ollama';
export type VoicePluginId = 'cosyvoice3-auto' | 'cosyvoice3-game-api' | 'cosyvoice3-gradio' | 'custom-tts-http';
export type MusicPluginId = 'adaptive-bgm-auto' | 'adaptive-bgm-midi' | 'kontakt-director' | 'browser-synth';

export interface VoicePluginSettings {
  id: VoicePluginId;
  endpoint: string;
  speed: number;
  seed: number;
}

export interface MusicPluginSettings {
  id: MusicPluginId;
  endpoint: string;
  preferKontakt: boolean;
  phraseBars: number;
  transitionBars: number;
}

const DEFAULT_PROVIDER: ProviderId = 'openrouter';
const DEFAULT_MODELS: Record<ProviderId, string> = {
  openrouter: 'deepseek/deepseek-chat',
  deepseek:   'deepseek-chat',
  ollama:     'qwen2.5:7b-instruct-q4_K_M'
};

const DEFAULT_VOICE_PLUGIN: VoicePluginSettings = {
  id: 'cosyvoice3-auto',
  endpoint: 'http://127.0.0.1:7861',
  speed: 1,
  seed: 20260602
};

const DEFAULT_MUSIC_PLUGIN: MusicPluginSettings = {
  id: 'adaptive-bgm-auto',
  endpoint: 'http://127.0.0.1:8765',
  preferKontakt: true,
  phraseBars: 4,
  transitionBars: 2
};

// API key 默认从 .env 读，源码不留明文；没有 .env 时为空，让用户在 AuthorPanel 粘贴
const DEFAULT_KEYS: Record<ProviderId, string> = {
  openrouter: (import.meta as any).env?.VITE_OPENROUTER_KEY ?? '',
  deepseek:   (import.meta as any).env?.VITE_DEEPSEEK_KEY ?? '',
  ollama:     ''
};

interface Persisted {
  selectedModel: string;
  locale: Locale;
  provider: ProviderId;
  // 每个 provider 独立的 key，互不干扰
  apiKeys: Record<ProviderId, string>;
  npcRenames: Record<string, string>;
  ttsEnabled: boolean;
  ttsEndpoint: string;
  voicePlugin: VoicePluginSettings;
  bgmEnabled: boolean;
  bgmEndpoint: string;
  musicPlugin: MusicPluginSettings;
}

interface Settings extends Persisted {
  setModel: (m: string) => void;
  setLocale: (l: Locale) => void;
  setProvider: (p: ProviderId) => void;
  setApiKey: (provider: ProviderId, k: string) => void;
  renameNpc: (entityId: string, newName: string) => void;
  setTtsEnabled: (enabled: boolean) => void;
  setTtsEndpoint: (endpoint: string) => void;
  setVoicePlugin: (id: VoicePluginId) => void;
  setVoiceEndpoint: (endpoint: string) => void;
  setVoiceSpeed: (speed: number) => void;
  setVoiceSeed: (seed: number) => void;
  setBgmEnabled: (enabled: boolean) => void;
  setBgmEndpoint: (endpoint: string) => void;
  setMusicPlugin: (id: MusicPluginId) => void;
  setMusicEndpoint: (endpoint: string) => void;
  setMusicPreferKontakt: (preferKontakt: boolean) => void;
  setMusicPhraseBars: (phraseBars: number) => void;
  setMusicTransitionBars: (transitionBars: number) => void;
}

function isProvider(x: any): x is ProviderId {
  return x === 'openrouter' || x === 'deepseek' || x === 'ollama';
}

function isVoicePluginId(x: unknown): x is VoicePluginId {
  return x === 'cosyvoice3-auto' || x === 'cosyvoice3-game-api' || x === 'cosyvoice3-gradio' || x === 'custom-tts-http';
}

function isMusicPluginId(x: unknown): x is MusicPluginId {
  return x === 'adaptive-bgm-auto' || x === 'adaptive-bgm-midi' || x === 'kontakt-director' || x === 'browser-synth';
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const provider: ProviderId = isProvider(p.provider) ? p.provider : DEFAULT_PROVIDER;
      // 兼容旧 schema：以前是单字符串 apiKey；如果检测到，归到 openrouter
      const legacyKey: string | undefined = typeof p.apiKey === 'string' ? p.apiKey : undefined;
      const stored: Partial<Record<ProviderId, string>> = (p.apiKeys && typeof p.apiKeys === 'object') ? p.apiKeys : {};
      const apiKeys: Record<ProviderId, string> = {
        openrouter: stored.openrouter ?? legacyKey ?? DEFAULT_KEYS.openrouter,
        deepseek:   stored.deepseek   ?? DEFAULT_KEYS.deepseek,
        ollama:     stored.ollama     ?? ''
      };
      const rawRenames = (p.npcRenames && typeof p.npcRenames === 'object') ? p.npcRenames : {};
      // 一次性清理：纯小写英文（明显是拼音乱打的脏值，比如 "qigai"）一律忽略
      const npcRenames: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawRenames)) {
        if (typeof v === 'string' && /^[a-z_]+$/.test(v.trim())) continue;
        npcRenames[k] = v as string;
      }
      const storedTtsEndpoint = typeof p.ttsEndpoint === 'string' ? p.ttsEndpoint : '';
      const ttsEndpoint = storedTtsEndpoint.includes('127.0.0.1:8008')
        ? 'http://127.0.0.1:7861'
        : storedTtsEndpoint || 'http://127.0.0.1:7861';
      const rawVoicePlugin = (p.voicePlugin && typeof p.voicePlugin === 'object') ? p.voicePlugin : {};
      const voicePlugin: VoicePluginSettings = {
        id: isVoicePluginId(rawVoicePlugin.id) ? rawVoicePlugin.id : DEFAULT_VOICE_PLUGIN.id,
        endpoint: typeof rawVoicePlugin.endpoint === 'string' ? rawVoicePlugin.endpoint : ttsEndpoint,
        speed: numberOr(rawVoicePlugin.speed, DEFAULT_VOICE_PLUGIN.speed),
        seed: numberOr(rawVoicePlugin.seed, DEFAULT_VOICE_PLUGIN.seed)
      };
      const legacyBgmEndpoint = typeof p.bgmEndpoint === 'string' ? p.bgmEndpoint : DEFAULT_MUSIC_PLUGIN.endpoint;
      const rawMusicPlugin = (p.musicPlugin && typeof p.musicPlugin === 'object') ? p.musicPlugin : {};
      const musicPlugin: MusicPluginSettings = {
        id: isMusicPluginId(rawMusicPlugin.id) ? rawMusicPlugin.id : DEFAULT_MUSIC_PLUGIN.id,
        endpoint: typeof rawMusicPlugin.endpoint === 'string' ? rawMusicPlugin.endpoint : legacyBgmEndpoint,
        preferKontakt: typeof rawMusicPlugin.preferKontakt === 'boolean' ? rawMusicPlugin.preferKontakt : DEFAULT_MUSIC_PLUGIN.preferKontakt,
        phraseBars: numberOr(rawMusicPlugin.phraseBars, DEFAULT_MUSIC_PLUGIN.phraseBars),
        transitionBars: numberOr(rawMusicPlugin.transitionBars, DEFAULT_MUSIC_PLUGIN.transitionBars)
      };
      return {
        selectedModel: p.selectedModel ?? DEFAULT_MODELS[provider],
        locale: p.locale === 'en' ? 'en' : DEFAULT_LOCALE,
        provider,
        apiKeys,
        npcRenames,
        ttsEnabled: typeof p.ttsEnabled === 'boolean' ? p.ttsEnabled : true,
        ttsEndpoint: voicePlugin.endpoint,
        voicePlugin,
        bgmEnabled: typeof p.bgmEnabled === 'boolean' ? p.bgmEnabled : true,
        bgmEndpoint: musicPlugin.endpoint,
        musicPlugin
      };
    }
  } catch { /* ignore */ }
  return {
    selectedModel: DEFAULT_MODELS[DEFAULT_PROVIDER],
    locale: DEFAULT_LOCALE,
    provider: DEFAULT_PROVIDER,
    apiKeys: { ...DEFAULT_KEYS },
    npcRenames: {},
    ttsEnabled: true,
    ttsEndpoint: DEFAULT_VOICE_PLUGIN.endpoint,
    voicePlugin: { ...DEFAULT_VOICE_PLUGIN },
    bgmEnabled: true,
    bgmEndpoint: DEFAULT_MUSIC_PLUGIN.endpoint,
    musicPlugin: { ...DEFAULT_MUSIC_PLUGIN }
  };
}

function save(state: Persisted) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

function snapshot(s: Settings): Persisted {
  return {
    selectedModel: s.selectedModel,
    locale: s.locale,
    provider: s.provider,
    apiKeys: s.apiKeys,
    npcRenames: s.npcRenames,
    ttsEnabled: s.ttsEnabled,
    ttsEndpoint: s.voicePlugin.endpoint,
    voicePlugin: s.voicePlugin,
    bgmEnabled: s.bgmEnabled,
    bgmEndpoint: s.musicPlugin.endpoint,
    musicPlugin: s.musicPlugin
  };
}

export const useSettingsStore = create<Settings>((set, get) => ({
  ...load(),
  setModel: (m) => { set({ selectedModel: m }); save(snapshot(get())); },
  setLocale: (l) => { set({ locale: l }); save(snapshot(get())); },
  setProvider: (p) => { set({ provider: p, selectedModel: DEFAULT_MODELS[p] }); save(snapshot(get())); },
  setApiKey: (provider, k) => {
    const next = { ...get().apiKeys, [provider]: k };
    set({ apiKeys: next });
    save(snapshot(get()));
  },
  renameNpc: (entityId, newName) => {
    const trimmed = newName.trim();
    const cur = { ...get().npcRenames };
    if (trimmed) cur[entityId] = trimmed;
    else delete cur[entityId];
    set({ npcRenames: cur });
    save(snapshot(get()));
    // 异步把 base/rules 里的旧名字也物理替换成新名字（写到 localStorage override）。
    // 用动态 import 避免和 entities.ts / DialogueEngine 的循环依赖。
    import('@/llm/RenameOps').then(m => {
      m.applyRenameToBackend(entityId, trimmed).catch(err => {
        console.warn('[rename] backend rewrite failed:', err);
      });
    }).catch(() => { /* 模块缺失就只走 UI 层 */ });
  },
  setTtsEnabled: (enabled) => { set({ ttsEnabled: enabled }); save(snapshot(get())); },
  setTtsEndpoint: (endpoint) => {
    const trimmed = endpoint.trim();
    set({ ttsEndpoint: trimmed, voicePlugin: { ...get().voicePlugin, endpoint: trimmed } });
    save(snapshot(get()));
  },
  setVoicePlugin: (id) => { set({ voicePlugin: { ...get().voicePlugin, id } }); save(snapshot(get())); },
  setVoiceEndpoint: (endpoint) => {
    const trimmed = endpoint.trim();
    set({ ttsEndpoint: trimmed, voicePlugin: { ...get().voicePlugin, endpoint: trimmed } });
    save(snapshot(get()));
  },
  setVoiceSpeed: (speed) => { set({ voicePlugin: { ...get().voicePlugin, speed } }); save(snapshot(get())); },
  setVoiceSeed: (seed) => { set({ voicePlugin: { ...get().voicePlugin, seed } }); save(snapshot(get())); },
  setBgmEnabled: (enabled) => { set({ bgmEnabled: enabled }); save(snapshot(get())); },
  setBgmEndpoint: (endpoint) => {
    const trimmed = endpoint.trim();
    set({ bgmEndpoint: trimmed, musicPlugin: { ...get().musicPlugin, endpoint: trimmed } });
    save(snapshot(get()));
  },
  setMusicPlugin: (id) => { set({ musicPlugin: { ...get().musicPlugin, id } }); save(snapshot(get())); },
  setMusicEndpoint: (endpoint) => {
    const trimmed = endpoint.trim();
    set({ bgmEndpoint: trimmed, musicPlugin: { ...get().musicPlugin, endpoint: trimmed } });
    save(snapshot(get()));
  },
  setMusicPreferKontakt: (preferKontakt) => { set({ musicPlugin: { ...get().musicPlugin, preferKontakt } }); save(snapshot(get())); },
  setMusicPhraseBars: (phraseBars) => { set({ musicPlugin: { ...get().musicPlugin, phraseBars } }); save(snapshot(get())); },
  setMusicTransitionBars: (transitionBars) => { set({ musicPlugin: { ...get().musicPlugin, transitionBars } }); save(snapshot(get())); }
}));

export function t() {
  return useSettingsStore.getState().locale;
}
