// 本地 Ollama 上跑的 scene-qwen3b（"灰路"场景模拟器）调用封装。
// 仅用于黄泉主道上的自由动作描写——纯演出，不改游戏 state。
// 不走 OllamaClient dispatcher（那个会被 Settings.provider 切到云端）。

import { useSettingsStore } from '@/state/Settings';

const SCENE_MODEL_URL = 'http://127.0.0.1:11434/api/generate';
const SCENE_MODEL_NAME = 'scene-qwen3b';
const REQUEST_TIMEOUT_MS = 60000;

// 黄泉路主道的场景锚点：用模型训练过的"灰路"词汇做映射，最大化重叠。
// 关键词重合：灰土 ≈ 灰色路面 / 雾贴地面 ≈ 灰雾 / 声音被吞 = 声音被吸收 / 距离失真同源。
// 显式补充黄泉路独有的：枯树 + 沉默鬼魂 + 没有尽头感。
const SCENE_PREFIX =
  '场景：黄泉路·主道。\n' +
  '脚下是没有尽头的灰土路，雾贴着地面爬，脚踝以下都被吞了。两侧偶有歪斜的枯树，树皮干裂如旧报纸。路面是青黑色碎石夹黄土，每一步落下没有声响——这里把声音也吃掉。鬼魂三三两两沉默地走过，低头，方向都朝向同一个深处，没人侧身让你也没人看你。\n' +
  '请按你熟悉的"颜色被同化、声音被吸收、距离失真、扰动后必归位"等法则描写下面这个动作落下后的瞬间。\n' +
  '只写结果，不解释设定。用第二人称。\n' +
  '动作：';

export interface SceneSimError {
  kind: 'unavailable' | 'timeout' | 'bad_response';
  detail?: string;
}

/**
 * 把玩家在主道上的自由动作喂给 scene-qwen3b，得到一段感官描写。
 * 失败抛 SceneSimError，由上层显示"（场景模拟器未连接）"提示行。
 */
export async function simulateAction(actionText: string): Promise<string> {
  const locale = useSettingsStore.getState().locale;
  const languageInstruction = locale === 'en'
    ? 'Output language: English only. Use second person "you", 60 to 150 words.\n'
    : '输出语言：简体中文。用第二人称"你"，80 到 180 个汉字。\n';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const r = await fetch(SCENE_MODEL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: SCENE_MODEL_NAME,
        prompt: languageInstruction + SCENE_PREFIX + actionText,
        stream: false,
        keep_alive: '15m',
        options: {
          temperature: 0.8,
          top_p: 0.9,
          num_predict: 250
        }
      }),
      signal: ctrl.signal
    });
    if (!r.ok) {
      throw { kind: 'unavailable', detail: `HTTP ${r.status}` } as SceneSimError;
    }
    const data = await r.json();
    const text = (data?.response ?? '').trim();
    if (!text) {
      throw { kind: 'bad_response', detail: 'empty response' } as SceneSimError;
    }
    return text;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw { kind: 'timeout' } as SceneSimError;
    }
    if (err?.kind) throw err; // 已经是 SceneSimError
    throw { kind: 'unavailable', detail: String(err?.message ?? err) } as SceneSimError;
  } finally {
    clearTimeout(timer);
  }
}
