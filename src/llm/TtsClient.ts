import { useSettingsStore } from '@/state/Settings';
import { duckBgm } from './BgmClient';

const NPC_VOICE_IDS: Record<string, string> = {
  laozhang: 'beggar_p281',
  maihuapo: 'flower_granny_p318',
  linwantang: 'lin_wantang_p238',
  xiaoyuan: 'xiaoyuan_p340',
  smuggler: 'chen_sangeng_p245',
  wuchang: 'wuchang_p227'
};

const GRADIO_LABELS: Record<string, string> = {
  beggar_p281: '乞丐 · beggar_p281',
  flower_granny_p318: '卖花婆 · flower_granny_p318',
  lin_wantang_p238: '林婉棠 · lin_wantang_p238',
  xiaoyuan_p340: '小圆 · xiaoyuan_p340',
  chen_sangeng_p245: '陈三更 · chen_sangeng_p245',
  wuchang_p227: '无常 · wuchang_p227'
};

let currentAudio: HTMLAudioElement | null = null;

function cleanForTts(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/（[^（）]*）/g, ' ')
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\[[^\[\]]*\]/g, ' ')
    .replace(/\*[^*]{0,160}\*/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}

export async function playNpcVoice(npcId: string, text: string): Promise<void> {
  const settings = useSettingsStore.getState();
  if (!settings.ttsEnabled) return;

  const characterId = NPC_VOICE_IDS[npcId];
  const cleaned = cleanForTts(text);
  if (!characterId || !cleaned) return;

  const endpoint = settings.ttsEndpoint.trim().replace(/\/+$/, '');
  if (!endpoint) return;

  try {
    const blob = await synthesize(endpoint, characterId, cleaned);
    if (blob) {
      await playBlob(blob);
    } else {
      console.warn('[tts] no audio returned', { npcId, characterId, endpoint });
    }
  } catch (err) {
    console.warn('[tts] play failed:', err);
  }
}

async function synthesize(endpoint: string, characterId: string, text: string): Promise<Blob | null> {
  const settings = useSettingsStore.getState();
  const plugin = settings.voicePlugin;
  if (plugin.id === 'cosyvoice3-game-api') {
    return synthesizeViaGameApi(endpoint, characterId, text, plugin.speed, plugin.seed);
  }
  if (plugin.id === 'cosyvoice3-gradio') {
    return synthesizeViaGradio(endpoint, characterId, text, plugin.speed, plugin.seed);
  }
  if (plugin.id === 'custom-tts-http') {
    return synthesizeViaCustomHttp(endpoint, characterId, text, plugin.speed, plugin.seed);
  }
  if (endpoint.includes(':7861')) {
    return synthesizeViaGradio(endpoint, characterId, text, plugin.speed, plugin.seed);
  }
  const direct = await synthesizeViaGameApi(endpoint, characterId, text, plugin.speed, plugin.seed).catch(() => null);
  if (direct) return direct;
  return synthesizeViaGradio('http://127.0.0.1:7861', characterId, text, plugin.speed, plugin.seed).catch(() => null);
}

async function synthesizeViaGameApi(endpoint: string, characterId: string, text: string, speed: number, seed: number): Promise<Blob | null> {
  const response = await fetch(`${endpoint}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      character_id: characterId,
      text,
      mode: 'fidelity',
      speed,
      tail_guard: 'strict',
      seed
    })
  });
  if (!response.ok) return null;
  const blob = await response.blob();
  return blob.size ? blob : null;
}

async function synthesizeViaCustomHttp(endpoint: string, characterId: string, text: string, speed: number, seed: number): Promise<Blob | null> {
  const response = await fetch(`${endpoint}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      voice: characterId,
      character_id: characterId,
      speed,
      seed
    })
  });
  if (!response.ok) return null;
  const blob = await response.blob();
  return blob.size ? blob : null;
}

async function synthesizeViaGradio(endpoint: string, characterId: string, text: string, speed: number, seed: number): Promise<Blob | null> {
  const characterLabel = GRADIO_LABELS[characterId];
  if (!characterLabel) return null;

  const start = await fetch(`${endpoint}/gradio_api/call/generate_voice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [
        text,
        characterLabel,
        '文本保真优先（游戏台词推荐）',
        '默认',
        '中',
        '默认',
        speed,
        '默认',
        '默认',
        '默认',
        '',
        '严格（短台词推荐）',
        seed
      ]
    })
  });
  if (!start.ok) {
    console.warn('[tts] gradio start failed', start.status, await start.text().catch(() => ''));
    return null;
  }
  const { event_id: eventId } = await start.json();
  if (!eventId) return null;

  const result = await fetch(`${endpoint}/gradio_api/call/generate_voice/${eventId}`);
  if (!result.ok) {
    console.warn('[tts] gradio result failed', result.status, await result.text().catch(() => ''));
    return null;
  }
  const eventText = await result.text();
  const dataLine = eventText
    .split('\n')
    .find(line => line.startsWith('data:'));
  if (!dataLine) return null;
  const parsed = JSON.parse(dataLine.slice(5).trim());
  const audioPath = parsed?.[0]?.path as string | undefined;
  const audioUrl = audioPath
    ? `${endpoint}/gradio_api/file=${encodeURIComponent(audioPath)}`
    : parsed?.[0]?.url as string | undefined;
  if (!audioUrl) {
    console.warn('[tts] gradio result missing audio url', eventText);
    return null;
  }

  const audioResponse = await fetch(audioUrl);
  if (!audioResponse.ok) {
    console.warn('[tts] audio fetch failed', audioResponse.status, audioUrl);
    return null;
  }
  const blob = await audioResponse.blob();
  return blob.size ? blob : null;
}

async function playBlob(blob: Blob): Promise<void> {
  currentAudio?.pause();
  if (currentAudio?.src) URL.revokeObjectURL(currentAudio.src);

  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  currentAudio = audio;
  audio.addEventListener('ended', () => {
    duckBgm(false);
    URL.revokeObjectURL(url);
  }, { once: true });
  audio.addEventListener('pause', () => duckBgm(false), { once: true });
  duckBgm(true);
  await audio.play();
  console.debug('[tts] playing audio', { bytes: blob.size });
}
