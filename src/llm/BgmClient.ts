import type { LocationId } from '@/world/locations';
import { useSettingsStore } from '@/state/Settings';

interface BgmNote {
  instrument: 'guqin' | 'xiao' | 'drone';
  pitch: number;
  velocity: number;
  start_seconds: number;
  duration_seconds: number;
}

interface BgmResult {
  estimatedSeconds: number;
  notes: BgmNote[];
}

interface BgmCue {
  mood: 'calm' | 'sad' | 'tense' | 'battle' | 'victory';
  intensity: number;
}

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let activeNodes: AudioScheduledSourceNode[] = [];
let loopTimer: number | null = null;
let currentCueKey = '';
let usingKontakt = false;

const cueCache = new Map<string, BgmResult>();

export function cueForGame(location: LocationId, wifeInParty: boolean, activeEnding: string | null): BgmCue {
  if (activeEnding) {
    if (activeEnding === 'four' || activeEnding === 'six') return { mood: 'victory', intensity: 0.55 };
    return { mood: 'sad', intensity: 0.72 };
  }
  if (wifeInParty) return { mood: 'sad', intensity: 0.42 };
  switch (location) {
    case 'main_road':
      return { mood: 'calm', intensity: 0.35 };
    case 'smuggler_path':
      return { mood: 'tense', intensity: 0.48 };
    case 'water_tank_path':
      return { mood: 'tense', intensity: 0.72 };
    case 'wilderness':
      return { mood: 'battle', intensity: 0.45 };
    case 'ancient_tree':
      return { mood: 'sad', intensity: 0.52 };
    default:
      return { mood: 'calm', intensity: 0.35 };
  }
}

export async function playBgmCue(cue: BgmCue): Promise<void> {
  const settings = useSettingsStore.getState();
  if (!settings.bgmEnabled) {
    stopBgm();
    return;
  }

  const cueKey = `${settings.bgmEndpoint}|${cue.mood}|${cue.intensity.toFixed(2)}`;
  if (cueKey === currentCueKey) return;
  currentCueKey = cueKey;

  const endpoint = settings.bgmEndpoint.trim().replace(/\/+$/, '');
  if (!endpoint) return;

  try {
    if (await playViaKontakt(endpoint, cue)) {
      usingKontakt = true;
      stopScheduledNodes();
      return;
    }
    usingKontakt = false;
    await ensureAudio();
    const result = await getCue(endpoint, cue);
    stopScheduledNodes();
    fadeMasterTo(0.18, 1.2);
    scheduleLoop(result);
  } catch (err) {
    console.warn('[bgm] failed:', err);
  }
}

export function stopBgm(): void {
  currentCueKey = '';
  void stopKontakt();
  if (loopTimer != null) {
    window.clearTimeout(loopTimer);
    loopTimer = null;
  }
  fadeMasterTo(0.0001, 0.8);
  window.setTimeout(stopScheduledNodes, 900);
}

export function duckBgm(ducked: boolean): void {
  if (usingKontakt) return;
  if (!masterGain || !ctx) return;
  fadeMasterTo(ducked ? 0.055 : 0.18, 0.35);
}

async function ensureAudio(): Promise<AudioContext> {
  const AudioCtx: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!ctx) {
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => undefined);
  }
  return ctx;
}

async function getCue(endpoint: string, cue: BgmCue): Promise<BgmResult> {
  const cacheKey = `${endpoint}|${cue.mood}|${cue.intensity.toFixed(2)}`;
  const cached = cueCache.get(cacheKey);
  if (cached) return cached;

  const response = await fetch(`${endpoint}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'single',
      mood: cue.mood,
      duration: 64,
      intensity: cue.intensity,
      transitionBars: 2,
      seed: seedForCue(cue)
    })
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  const result = await response.json() as BgmResult;
  cueCache.set(cacheKey, result);
  return result;
}

async function playViaKontakt(endpoint: string, cue: BgmCue): Promise<boolean> {
  const portName = await recommendedKontaktPort(endpoint);
  if (!portName) return false;

  const response = await fetch(`${endpoint}/api/director/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mood: cue.mood,
      intensity: cue.intensity,
      phraseBars: 4,
      transitionBars: 2,
      seed: '',
      portName
    })
  });
  if (!response.ok) {
    console.warn('[bgm] kontakt director failed', response.status, await response.text().catch(() => ''));
    return false;
  }
  console.debug('[bgm] kontakt director playing', { portName, cue });
  return true;
}

async function recommendedKontaktPort(endpoint: string): Promise<string | null> {
  try {
    const response = await fetch(`${endpoint}/api/midi/ports`);
    if (!response.ok) return null;
    const status = await response.json() as { outputs?: string[]; recommended?: string };
    const outputs = status.outputs ?? [];
    if (status.recommended && isKontaktPort(status.recommended)) return status.recommended;
    return outputs.find(isKontaktPort) ?? null;
  } catch {
    return null;
  }
}

async function stopKontakt(): Promise<void> {
  const endpoint = useSettingsStore.getState().bgmEndpoint.trim().replace(/\/+$/, '');
  if (!endpoint) return;
  try {
    await fetch(`${endpoint}/api/director/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
  } catch {
    // ignore
  }
}

function isKontaktPort(name: string): boolean {
  const normalized = name.toLowerCase();
  return name.includes('BGM_TO_KONTAKT') || normalized.includes('kontakt');
}

function scheduleLoop(result: BgmResult): void {
  if (!ctx || !masterGain) return;
  const loopLength = Math.max(8, result.estimatedSeconds || 32);
  const startAt = ctx.currentTime + 0.15;
  scheduleNotes(result.notes, startAt);
  loopTimer = window.setTimeout(() => scheduleLoop(result), Math.max(1000, (loopLength - 1) * 1000));
}

function scheduleNotes(notes: BgmNote[], baseTime: number): void {
  if (!ctx || !masterGain) return;
  for (const note of notes) {
    const start = baseTime + note.start_seconds;
    const duration = Math.max(0.08, note.duration_seconds);
    const freq = midiToFreq(note.pitch);
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = note.instrument === 'xiao' ? 'sine' : 'triangle';
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    overtone.frequency.setValueAtTime(freq * (note.instrument === 'guqin' ? 2.01 : 1.5), start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(note.instrument === 'drone' ? 700 : note.instrument === 'xiao' ? 1600 : 2200, start);
    filter.Q.setValueAtTime(note.instrument === 'guqin' ? 4 : 1.8, start);

    const level = (note.velocity / 127) * (note.instrument === 'drone' ? 0.075 : 0.145);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level), start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    overtoneGain.gain.setValueAtTime(note.instrument === 'drone' ? 0.01 : 0.045, start);
    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + duration + 0.08);
    overtone.stop(start + duration + 0.08);
    activeNodes.push(osc, overtone);
  }
}

function stopScheduledNodes(): void {
  for (const node of activeNodes) {
    try { node.stop(); } catch { /* already stopped */ }
  }
  activeNodes = [];
  if (loopTimer != null) {
    window.clearTimeout(loopTimer);
    loopTimer = null;
  }
}

function fadeMasterTo(value: number, seconds: number): void {
  if (!ctx || !masterGain) return;
  const now = ctx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
  masterGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, value), now + seconds);
}

function midiToFreq(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}

function seedForCue(cue: BgmCue): number {
  const moodBase: Record<BgmCue['mood'], number> = {
    calm: 2026060801,
    sad: 2026060802,
    tense: 2026060803,
    battle: 2026060804,
    victory: 2026060805
  };
  return moodBase[cue.mood] + Math.round(cue.intensity * 100);
}
