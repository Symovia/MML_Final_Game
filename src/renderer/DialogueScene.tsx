import React, { useEffect, useRef, useState } from 'react';
import { parseNpcSpeech, speak, narrate } from '@/llm/DialogueEngine';
import { useEchoStore } from '@/state/WorldEcho';
import { useSettingsStore } from '@/state/Settings';
import { useGameStore } from '@/state/Game';
import { entityById, displayName, entityHint, GENERIC_NAME_QUESTIONS } from '@/world/entities';
import { STRINGS } from '@/i18n/strings';
import { usePersonaStore } from '@/state/PersonaState';
import { useConfirmStore } from '@/state/Confirm';
import { useAchievementStore } from '@/state/Achievements';
import { playNpcVoice } from '@/llm/TtsClient';

interface Line { role: 'user' | 'npc' | 'action' | 'narration'; text: string; actionText?: string; streaming?: boolean; silent?: boolean; }

// 玩家明确想"离开/走开"的关键字 —— 这种动作直接退出对话，交给 onAction 路由场景。
const LEAVE_HINTS = /(离开|走开|转身|出去|退后|走人|不想说了|不聊了|告辞|告别)/;

export const DialogueScene: React.FC<{ entityId: string; onAction?: (text: string) => void }> = ({ entityId, onAction }) => {
  const entity = entityById(entityId);
  const currentNpcId = entity?.npcId ?? '';
  const known = useGameStore(s => s.knownEntities);
  const markKnown = useGameStore(s => s.markKnown);
  const setFlag = useGameStore(s => s.setFlag);
  const go = useGameStore(s => s.go);
  const leaveDialogue = useGameStore(s => s.leaveDialogue);
  const flags = useGameStore(s => s.flags);
  const wifeInParty = !!flags.wifeInParty;
  const wifeHistoryLen = usePersonaStore(s => (s.personas['linwantang']?.history.length) ?? 0);
  const wifeTurns = Math.floor(wifeHistoryLen / 2);
  // 无常 · 结局六状态机
  const wuchangInsist = Number(flags.wuchang_insist_count ?? 0);
  const wuchangAskedFear = !!flags.wuchang_asked_fear;
  const playerFear = (flags.player_fear as string) || '';
  const wuchangOfferedReplacement = !!flags.wuchang_offered_replacement;
  const fearCascadeRunning = !!flags.wuchang_fear_cascade_running;
  const [fearVisualOn, setFearVisualOn] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState('');
  const [actionInput, setActionInput] = useState('');
  const [busy, setBusy] = useState(false);
  const streamingRef = useRef('');
  const logRef = useRef<HTMLDivElement>(null);
  const spokenLineKeysRef = useRef<Set<string>>(new Set());
  const persistEcho = useEchoStore(s => s.persist);
  const addCarving = useEchoStore(s => s.addCarving);
  const locale = useSettingsStore(s => s.locale);
  const S = STRINGS[locale];

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);

  useEffect(() => {
    spokenLineKeysRef.current.clear();
  }, [currentNpcId]);

  useEffect(() => {
    if (!currentNpcId) return;
    lines.forEach((line, index) => {
      if (line.role !== 'npc' || line.streaming || line.silent || !line.text.trim()) return;
      const key = `${index}:${line.text}`;
      if (spokenLineKeysRef.current.has(key)) return;
      spokenLineKeysRef.current.add(key);
      void playNpcVoice(currentNpcId, line.text);
    });
  }, [lines, currentNpcId]);

  // 自动开场 / 续接：
  //   - 如果 PersonaState 里这个 NPC 已经有历史 → 把历史灌进 UI，不再重复"走近招呼"
  //   - 否则才走"玩家走近"的自动开场
  // 历史持久化在 localStorage（PersonaState），所以离开 / 再进 / 刷新页面都不丢，
  // 直到点了"开始新一轮"才会清。
  const greetedKeyRef = useRef('');
  useEffect(() => {
    if (!entity || !entity.npcId) return;
    const greetedKey = `${entity.npcId}:${locale}`;
    if (greetedKeyRef.current === greetedKey) return;
    greetedKeyRef.current = greetedKey;

    const persona = usePersonaStore.getState().personas[entity.npcId];
    const existing = persona?.historyLocale === locale ? (persona.history ?? []) : [];
    // 过滤掉系统注入的"玩家走近"假 user 消息——不让它出现在 UI 上
    const AUTO_GREET = /^(（玩家(走近|没开口)|\(The player (approaches|came closer|stands))/;
    const restored: Line[] = [];
    for (const msg of existing) {
      if (msg.role === 'user') {
        if (AUTO_GREET.test(msg.content)) continue;
        restored.push({ role: 'user', text: msg.content });
      } else if (msg.role === 'assistant') {
        restored.push({ role: 'npc', text: msg.content, silent: true });
      }
    }
    // 特例：无常 + 妻子在队 + 这一轮还没说过那句开场白 → 注入"你终究还是找到她了"
    // 这里独立于 history 判断——即使玩家之前一个人来过、有历史，
    // 这次"带着妻子第一次走到他面前"也要触发一次。
    const needWuchangIntro =
      entity.npcId === 'wuchang' &&
      wifeInParty &&
      !useGameStore.getState().flags.wuchang_intro_with_wife;

    if (restored.length > 0) {
      setLines(restored);
      if (needWuchangIntro) {
        const introLine = locale === 'en' ? 'You found her after all.' : '你终究还是找到她了。';
        setLines(ls => [...ls, { role: 'npc', text: introLine }]);
        usePersonaStore.getState().pushHistory(
          'wuchang',
          locale === 'en'
            ? '(The player approaches you with his wife Lin Wantang beside him. She stands at his side, thin and quiet.)'
            : '（玩家带着妻子林晚棠一起走到你面前。妻子站在他身侧，瘦弱、安静。）',
          introLine
        );
        useGameStore.getState().setFlag('wuchang_intro_with_wife', true);
      }
      return; // 跳过自动招呼
    }

    if (needWuchangIntro) {
      const introLine = locale === 'en' ? 'You found her after all.' : '你终究还是找到她了。';
      setLines([{ role: 'npc', text: introLine }]);
      usePersonaStore.getState().pushHistory(
        'wuchang',
        locale === 'en'
          ? '(The player approaches you with his wife Lin Wantang beside him. She stands at his side, thin and quiet.)'
          : '（玩家带着妻子林晚棠一起走到你面前。妻子站在他身侧，瘦弱、安静。）',
        introLine
      );
      useGameStore.getState().setFlag('wuchang_intro_with_wife', true);
      return;
    }

    // 首次见面：走原本的自动开场
    (async () => {
      setBusy(true);
      setLines([{ role: 'npc', text: '', streaming: true }]);
      streamingRef.current = '';
      try {
        const autoGreetText = locale === 'en'
          ? '(The player approaches without speaking, only standing there and looking at you. Respond with one action or one very short greeting. Do not exceed one sentence.)'
          : '（玩家走近，没开口，只是站在那儿看着你。请用一个动作或一句很短的招呼回应，不要超过一句。）';
        const reply = await speak(entity.npcId!, autoGreetText, {
          onToken: (t) => {
            streamingRef.current += t;
            const parsed = parseNpcSpeech(streamingRef.current);
            setLines(ls => {
              const copy = [...ls];
              copy[copy.length - 1] = { role: 'npc', text: parsed.text, actionText: parsed.actionText, streaming: true };
              return copy;
            });
          }
        });
        setLines([{ role: 'npc', text: reply.text, actionText: reply.actionText }]);
      } catch {
        setLines([]);
      } finally {
        setBusy(false);
      }
    })();
  }, [entity?.npcId, locale]);

  if (!entity || !entity.npcId) {
    return <div className="dialogue-empty">（没有可对话的对象。）</div>;
  }
  const npcId = entity.npcId;
  const speakerName = displayName(entity, known);

  // 命中 nameTriggers / 通用问名的统一判断
  const hitsNameTrigger = (text: string): boolean => {
    const triggers = entity.nameTriggers ?? [];
    return triggers.some(re => re.test(text)) || GENERIC_NAME_QUESTIONS.test(text);
  };

  /**
   * 返回：
   *   - 'none'          : 这一句没命中名字识别
   *   - 'first-attempt' : 第一次命中 → 林晚棠进入 panic 阶段（慌乱否认），不调 markKnown
   *   - 'recognized'    : 第二次命中 → 真正相认，调 markKnown，stage=recognized，触发强制告白
   *   - 'already'       : 之前已经相认过，本次只是又喊了一次
   */
  const checkNameReveal = (text: string): 'none' | 'first-attempt' | 'recognized' | 'already' => {
    if (!hitsNameTrigger(text)) return 'none';

    // 林晚棠走两段式
    if (entityId === 'linwantang') {
      const stage = (useGameStore.getState().flags.linwantang_stage as string | undefined) ?? 'hiding';
      if (stage === 'recognized' || stage === 'companion') return 'already';
      if (stage === 'panic') {
        // 第二次命中 → 真正相认
        setFlag('linwantang_stage', 'recognized');
        markKnown(entityId);
        return 'recognized';
      }
      // hiding → panic（第一次命中）
      setFlag('linwantang_stage', 'panic');
      return 'first-attempt';
    }

    // 其它 NPC：保持原逻辑——一刀切 markKnown
    if (known[entityId]) return 'already';
    markKnown(entityId);
    return 'recognized';
  };

  // 林晚棠相认后强制告白：LLM 自由回应一条之后，自动接着弹两条脚本台词
  const triggerForcedDeathReveal = async () => {
    const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
    const line1 = locale === 'en'
      ? 'The night you collapsed... I was close too. I had been close for a long time. Pancreatic cancer. I held on for more than half a year. In those last days, even the doctors spoke softly to me. I knew.'
      : '你倒下那一晚……我也快了。早就快了。胰腺癌，撑了大半年。最后那几天医生跟我说话都尽量轻——我心里清楚。';
    const line2 = locale === 'en'
      ? 'I heard the nurse rush out of the ward calling for resuscitation, and I knew it was you. After they pushed you away, it was not long before I came to Huangquan too.'
      : '我在病房里听见护士冲出去喊抢救——就知道是你。等他们把你推走，没多久，我也跟着来到了黄泉。';

    await wait(900);
    setLines(ls => [...ls, { role: 'npc', text: line1 }]);
    usePersonaStore.getState().pushHistory(
      'linwantang',
      locale === 'en'
        ? '(Continuing from the last sentence, Lin Wantang speaks before Shen Du can ask again.)'
        : '（接着上一句，林晚棠没有等沈渡再问，主动往下说。）',
      line1
    );

    await wait(1700);
    setLines(ls => [...ls, { role: 'npc', text: line2 }]);
    usePersonaStore.getState().pushHistory(
      'linwantang',
      locale === 'en'
        ? '(She pauses, then continues before he can interrupt.)'
        : '（她顿了顿，继续说，没让他打断。）',
      line2
    );
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);

    // 拦截：无常问完"最恐惧"，玩家这一句就是答案 → 不走 LLM，进入 cascade
    if (npcId === 'wuchang' && wuchangAskedFear && !playerFear) {
      setLines(ls => [...ls, { role: 'user', text }]);
      setFlag('player_fear', text);
      setBusy(false);
      void runFearCascade(text);
      return;
    }

    const revealResult = checkNameReveal(text);
    setLines(ls => [...ls, { role: 'user', text }, { role: 'npc', text: '', streaming: true }]);
    streamingRef.current = '';
    try {
      const reply = await speak(npcId, text, {
        onToken: (t) => {
          streamingRef.current += t;
          const parsed = parseNpcSpeech(streamingRef.current);
          setLines(ls => {
            const copy = [...ls];
            copy[copy.length - 1] = { role: 'npc', text: parsed.text, actionText: parsed.actionText, streaming: true };
            return copy;
          });
        }
      });
      setLines(ls => {
        const copy = [...ls];
        copy[copy.length - 1] = { role: 'npc', text: reply.text, actionText: reply.actionText };
        return copy;
      });
      if (text.length >= 4 && text.length <= 30) {
        addCarving(text);
        await persistEcho();
      }
      // 林晚棠刚相认 → 在 LLM 那条情绪反应之后，自动接两条脚本死亡告白
      if (revealResult === 'recognized' && entityId === 'linwantang') {
        await triggerForcedDeathReveal();
      }
    } catch (e) {
      setLines(ls => {
        const copy = [...ls];
        copy[copy.length - 1] = { role: 'npc', text: S.silentError((e as Error).message) };
        return copy;
      });
    } finally {
      setBusy(false);
    }
  };

  const sendAction = async () => {
    const text = actionInput.trim();
    if (!text || busy) return;
    setActionInput('');

    // 玩家想离开 → 直接交给 LocationView 处理，跳出对话。
    if (LEAVE_HINTS.test(text)) {
      setLines(ls => [...ls, { role: 'action', text: `（${text}）` }]);
      if (onAction) onAction(text);
      return;
    }

    // 其余动作 → 留在对话内：先记一行动作，再让 LLM 以"旁白 + 对方反应"的口吻回应。
    setBusy(true);
    setLines(ls => [
      ...ls,
      { role: 'action', text: `（${text}）` },
      { role: 'narration', text: '', streaming: true }
    ]);
    streamingRef.current = '';
    const sceneHint = `玩家正与"${speakerName}"对峙：${entityHint(entity)}`;
    try {
      const reply = await narrate(sceneHint, text, {
        onToken: (t) => {
          streamingRef.current += t;
          setLines(ls => {
            const copy = [...ls];
            copy[copy.length - 1] = { role: 'narration', text: streamingRef.current, streaming: true };
            return copy;
          });
        }
      });
      setLines(ls => {
        const copy = [...ls];
        copy[copy.length - 1] = { role: 'narration', text: reply };
        return copy;
      });
    } catch (e) {
      setLines(ls => {
        const copy = [...ls];
        copy[copy.length - 1] = { role: 'narration', text: '（动作落在灰雾里，没有回应。）' };
        return copy;
      });
    } finally {
      setBusy(false);
    }
  };

  // re-read display name after potential markKnown (zustand subscription will rerender)
  const liveSpeakerName = displayName(entity, useGameStore.getState().knownEntities);

  // ===== 偷渡客 · 离开线 =====
  const hasTicket = useGameStore(s => s.inventory.includes('boat_ticket'));
  const hasHairpin = useGameStore(s => s.inventory.includes('hairpin'));
  const ticketGiven = !!flags.ticket_given;
  const hairpinGiven = !!flags.hairpin_given;
  const smugglerQuestionOpen = !!flags.smuggler_question_open;
  const soloMemoryExempt = hasTicket || hairpinGiven;  // 妻不在场，是否能保留记忆

  const offerTicket = () => {
    if (busy || ticketGiven) return;
    setLines(ls => [
      ...ls,
      { role: 'user', text: '（你从怀里掏出那张冷得发硬的船票，递过去。）' },
      { role: 'npc', text: '（他眯起眼，把船票贴近鼻子嗅了一下。"……缸底的。是真的。"他把它揣进袖里。）' }
    ]);
    setFlag('ticket_given', true);
  };

  const offerHairpin = () => {
    if (busy || hairpinGiven) return;
    if (wifeInParty && !ticketGiven) {
      // 先票后簪 — 没给船票就给发簪，他不收
      setLines(ls => [
        ...ls,
        { role: 'user', text: '（你想把发簪递过去。）' },
        { role: 'npc', text: '（他摆手）船票呢？没票，簪子也送不动两个人。' }
      ]);
      return;
    }
    setFlag('hairpin_given', true);
    setLines(ls => [...ls, { role: 'user', text: '（你把生锈的发簪递过去。簪头上一个"汐"字。）' }]);

    if (wifeInParty) {
      setLines(ls => [...ls, { role: 'npc', text: '（他接过去，手抖了一下。沉默很久。）……这趟，两个人。我送。' }]);
    } else {
      // 无妻 → 偷渡客想起一切，豁免记忆
      setFlag('smuggler_remembered', true);
      setLines(ls => [...ls, {
        role: 'npc',
        text: '（他接过发簪，手抖得几乎握不住。"……是她。"他低头看了很久，眼眶湿了。）这一回……我不收你的记忆。当年她托我别丢，我丢了三百年——你帮我找回来。这一趟，我欠你的。'
      }]);
    }
  };

  // 准备离开：触发结局判定
  const onReadyToLeave = () => {
    if (busy) return;
    // 妻在场 → 必须**已交发簪**才能进 ENDING_5；没交 → 偷渡客拒绝（含糊点出"那东西"）
    if (wifeInParty) {
      if (!hairpinGiven) {
        setLines(ls => [
          ...ls,
          { role: 'user', text: '> 准备离开' },
          { role: 'npc', text: '（他扫了你一眼，又扫了妻子一眼，把那只黑水碗推开。）"两个人？……一张票送不动两个魂。除非您能让我想起点什么。"' }
        ]);
        return;
      }
      useConfirmStore.getState().ask('是否确认离开黄泉路？', () => {
        setLines(ls => [...ls, { role: 'user', text: '> 准备离开' }]);
        setFlag('ending_five', true);
      });
      return;
    }
    // 妻不在场
    if (soloMemoryExempt) {
      // 有票 / 已交发簪 → 直接 ENDING_4（需二次确认）
      useConfirmStore.getState().ask('是否确认离开黄泉路？', () => {
        setLines(ls => [...ls, { role: 'user', text: '> 准备离开' }]);
        setFlag('ending_four', true);
      });
      return;
    }
    // 弹失忆问答（这一步不进结局，不需要确认）
    setLines(ls => [
      ...ls,
      { role: 'user', text: '> 准备离开' },
      { role: 'npc', text: '（他把那只粗陶碗推到你面前。"喝下去，记忆归我。你才能走。"）你愿意失去全部记忆，跟我走吗？' }
    ]);
    setFlag('smuggler_question_open', true);
  };

  const answerMemoryYes = () => {
    if (busy) return;
    useConfirmStore.getState().ask('是否确认离开黄泉路？', () => {
      setLines(ls => [
        ...ls,
        { role: 'user', text: '（你接过那只碗，把水喝下去。）' }
      ]);
      setFlag('smuggler_question_open', false);
      setFlag('ending_three', true);
    });
  };

  const answerMemoryNo = () => {
    if (busy) return;
    setLines(ls => [
      ...ls,
      { role: 'user', text: '（你摇头，把碗推回去。）' },
      { role: 'npc', text: '（他不恼，慢慢收回碗。）……想清楚了再回来找我。准备好就说。' }
    ]);
    setFlag('smuggler_question_open', false);
  };

  // 偷渡客按钮显示条件
  const isSmuggler = npcId === 'smuggler';
  const showGiveTicket  = isSmuggler && hasTicket && !ticketGiven && !smugglerQuestionOpen && !flags.ending_five;
  const showGiveHairpin = isSmuggler && hasHairpin && !hairpinGiven && !smugglerQuestionOpen && !flags.ending_five;
  const showReadyBtn    = isSmuggler && !smugglerQuestionOpen && !flags.ending_three && !flags.ending_four && !flags.ending_five;
  const showMemoryYesNo = isSmuggler && smugglerQuestionOpen;

  // 无常 · 阶段 2：玩家点「坚持两人一起离开」
  const insistOnce = () => {
    if (busy) return;
    const next = wuchangInsist + 1;
    setFlag('wuchang_insist_count', next);
    setLines(ls => [...ls, { role: 'user', text: '（你站着不动，眼神坚定）我们要一起走。' }]);
    if (next < 3) {
      // 中间两次：让 LLM 给出回应
      void (async () => {
        setBusy(true);
        setLines(ls => [...ls, { role: 'npc', text: '', streaming: true }]);
        streamingRef.current = '';
        try {
          const reply = await speak('wuchang', '（玩家又一次坚持要"两个人一起走"。你的灰袍微微动了一下。简短回应，不超过两句，提一下契约 / 代价 / 永世这个范畴。）', {
            onToken: (t) => {
              streamingRef.current += t;
              const parsed = parseNpcSpeech(streamingRef.current);
              setLines(ls => {
                const copy = [...ls];
                copy[copy.length - 1] = { role: 'npc', text: parsed.text, actionText: parsed.actionText, streaming: true };
                return copy;
              });
            }
          });
          setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'npc', text: reply.text, actionText: reply.actionText }; return c; });
        } catch { /* swallow */ } finally { setBusy(false); }
      })();
    } else {
      // 第 3 次 → 无常正式发问"最恐惧"
      setFlag('wuchang_asked_fear', true);
      const ask = locale === 'en'
        ? '...then tell me. What is the thing you fear most?'
        : '……那你告诉我。你最恐惧的事物，是什么？';
      setTimeout(() => {
        setLines(ls => [...ls, { role: 'npc', text: ask }]);
        usePersonaStore.getState().pushHistory(
          'wuchang',
          locale === 'en'
            ? '(The player insists for the third time that the two of them leave together, with absolute resolve.)'
            : '（玩家第三次坚持两人一起走，态度极其坚决。）',
          ask
        );
      }, 400);
    }
  };

  // 无常 · 阶段 4：玩家答完恐惧 → 触发 cascade
  const runFearCascade = async (fearText: string) => {
    setFlag('wuchang_fear_cascade_running', true);
    setFearVisualOn(true);
    // 1) 根据 fearText 颜色播放音效
    playFearSound(fearText);

    // 2) 旁白：场景变形
    const distortionLine = `——空气陡然黏住。旷野的灰开始翻起，地面、天、雾、远处的枯树……一切的纹理朝你说出的"${fearText}"扭过去。颜色在变。你的耳朵里嗡了一下。`;
    setLines(ls => [...ls, { role: 'narration', text: distortionLine }]);

    // 3) LLM 旁白器扩写一段恐惧的具象
    await new Promise(r => setTimeout(r, 800));
    setLines(ls => [...ls, { role: 'narration', text: '', streaming: true }]);
    try {
      const sceneHint = `玩家与妻子林晚棠站在旷野中央。无常面前。玩家刚刚说出他最恐惧的事物是"${fearText}"。这个东西的形状此刻正从地面、雾里、空气里渗出来——具体的、骇人的、贴着他脸的样子。`;
      const reply = await narrate(sceneHint, `恐惧"${fearText}"的具象化`, {
        onToken: (t) => {
          streamingRef.current += t;
          setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'narration', text: streamingRef.current, streaming: true }; return c; });
        }
      });
      setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'narration', text: reply }; return c; });
    } catch {
      setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'narration', text: '（那东西正在你眼前长出来。你闭眼，它还在。）' }; return c; });
    }

    // 恐惧具象化已展示出来 → 解锁隐藏成就
    useAchievementStore.getState().unlock('see_wuchang_vision');

    // 4) 无常用芮汐的剧情解释 + 给出条件
    await new Promise(r => setTimeout(r, 600));
    setLines(ls => [...ls, { role: 'npc', text: '', streaming: true }]);
    try {
      const reply = await speak('wuchang', `（玩家说出他最害怕的是"${fearText}"。你看着他和妻子林晚棠，第一次抬眼正眼看他们。你想起芮汐——那个跳进缸里的女孩，你当年没救她。你愿意在他们身上做一次了断。请说一段话，包含：① 他们俩让你想起芮汐；② 你当年没救她，是你的错；③ 这一次，你愿意让两人一起回去；④ 代价是他下一世化为新的"无常"，永与他刚说出的那个恐惧"${fearText}"作伴。100-180 字，断句留白。）`, {
        onToken: (t) => {
          streamingRef.current += t;
          const parsed = parseNpcSpeech(streamingRef.current);
          setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'npc', text: parsed.text, actionText: parsed.actionText, streaming: true }; return c; });
        }
      });
      setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'npc', text: reply.text, actionText: reply.actionText }; return c; });
    } catch {
      setLines(ls => { const c = [...ls]; c[c.length - 1] = { role: 'npc', text: '……我曾经追过一个孩子，她跳进了缸里。我没有捞她。这一次——你们俩，让她回去。代价：你下一世化为我，永与你刚才说的那东西作伴。'};return c; });
    }

    setFlag('wuchang_offered_replacement', true);
    setFlag('wuchang_fear_cascade_running', false);
    // 视觉变形保留几秒后退
    setTimeout(() => setFearVisualOn(false), 4000);
  };

  // 无常 · 阶段 6：玩家接受化身代价 → 触发结局六
  const acceptReplacement = () => {
    if (busy) return;
    useConfirmStore.getState().ask('是否确认离开黄泉路？', () => {
      setLines(ls => [...ls, { role: 'user', text: '（你看了妻子一眼，转回头）……我签。让她回去。' }]);
      setFlag('ending_six', true);
    });
  };

  // 无常 · 阶段 2 按钮显示条件
  const showInsistBtn = npcId === 'wuchang' && wifeInParty && !wuchangAskedFear && !wuchangOfferedReplacement && !fearCascadeRunning;
  // 无常 · 阶段 5 按钮显示条件
  const showAcceptBtn = npcId === 'wuchang' && wuchangOfferedReplacement && !flags.ending_six;

  return (
    <>
        <div
          className={`dialogue-log ${fearVisualOn ? 'fear-distortion' : ''}`}
          ref={logRef}
        >
          {lines.map((l, i) => {
            const npcLine = l.role === 'npc' && !l.actionText ? parseNpcSpeech(l.text) : undefined;
            const npcAction = l.actionText ?? npcLine?.actionText;
            const npcText = npcLine?.text ?? l.text;
            return (
              <div key={i} className={`line line-${l.role} ${l.streaming ? 'streaming' : ''}`}>
                {l.role === 'action'
                  ? <span className="action-tag">动作</span>
                  : l.role === 'narration'
                    ? <span className="narration-tag">旁白</span>
                    : <span className="speaker">{l.role === 'user' ? S.playerName : speakerName}</span>}
                {l.role === 'npc' && npcAction && (
                  <div className="npc-action-text">{npcAction}</div>
                )}
                {l.role === 'npc' ? npcText : l.text}
              </div>
            );
          })}
        </div>

        {/* 偷渡客 · 给凭证按钮 */}
        {(showGiveTicket || showGiveHairpin) && (
          <div style={{ padding: '0 12px 4px', display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            {showGiveTicket && (
              <button disabled={busy} onClick={offerTicket} style={smugglerBtn}>
                交 出 船 票
              </button>
            )}
            {showGiveHairpin && (
              <button disabled={busy} onClick={offerHairpin} style={smugglerBtn}>
                交 出 发 簪
              </button>
            )}
          </div>
        )}

        {/* 偷渡客 · 准备离开 */}
        {showReadyBtn && (
          <div style={{ padding: '0 12px 4px', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button disabled={busy} onClick={onReadyToLeave} style={{ ...smugglerBtn, borderColor: '#b04a3c', color: '#b04a3c' }}>
              准 备 离 开
            </button>
          </div>
        )}

        {/* 偷渡客 · 失忆问答 是 / 否 */}
        {showMemoryYesNo && (
          <div style={{ padding: '0 12px 8px', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button disabled={busy} onClick={answerMemoryYes} style={{ ...smugglerBtn, borderColor: '#b04a3c', color: '#b04a3c' }}>
              是 · 接 受 失 忆
            </button>
            <button disabled={busy} onClick={answerMemoryNo} style={smugglerBtn}>
              否 · 再 想 想
            </button>
          </div>
        )}

        {/* 无常 · 阶段 2：坚持两人一起离开 */}
        {showInsistBtn && (
          <div style={{ padding: '0 12px 8px', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              disabled={busy}
              onClick={insistOnce}
              style={wuchangBtn}
            >
              坚 持 两 人 一 起 离 开 {wuchangInsist > 0 ? `(${wuchangInsist}/3)` : ''}
            </button>
          </div>
        )}

        {/* 无常 · 阶段 5：接受化身无常的代价 */}
        {showAcceptBtn && (
          <div style={{ padding: '0 12px 8px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              disabled={busy}
              onClick={acceptReplacement}
              style={{ ...wuchangBtn, borderColor: '#b04a3c', color: '#b04a3c' }}
            >
              接 受 化 身 无 常 的 代 价
            </button>
          </div>
        )}

        {/* 妻子专属：聊够 3 轮 + 还没入队 → 出现「带林晚棠离开」按钮 */}
        {entityId === 'linwantang' && !wifeInParty && wifeTurns >= 3 && known.linwantang && (
          <div style={{ padding: '0 12px 8px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

                // 1) 沈渡强制台词
                const husbandLine = locale === 'en'
                  ? "Come with me, Wantang. I know I can take you out of this place."
                  : '一起走吧婉棠，我一定可以带你离开这个地方。';
                setLines(ls => [...ls, { role: 'user', text: husbandLine }]);
                await wait(1500);

                // 2) 林晚棠强制回应（她心里清楚契约，只能轻轻嗯一声）
                const wifeLine = locale === 'en' ? '...mm.' : '……嗯……';
                setLines(ls => [...ls, { role: 'npc', text: wifeLine }]);
                // 写进 PersonaState 历史，让后续对话里她记得这句承诺
                usePersonaStore.getState().pushHistory('linwantang', husbandLine, wifeLine);
                await wait(1500);

                // 3) 切换到 companion 阶段 + 入队 + 解锁隐藏成就
                setFlag('wifeInParty', true);
                setFlag('linwantang_stage', 'companion');
                useAchievementStore.getState().unlock('find_linwantang');

                // 4) 旁白：一起离开古槐
                setLines(ls => [...ls, {
                  role: 'narration',
                  text: locale === 'en'
                    ? 'You tighten your grip on her hand. Her knuckles are cold as water. Together, you leave the ancient locust tree.'
                    : '你握紧她的手。她的指节凉得像水。——你们一起离开了古槐。'
                }]);
                await wait(1600);

                setBusy(false);
                leaveDialogue();
                go('main_road');
              }}
              style={{
                background: 'transparent', color: '#b04a3c',
                border: '1px solid rgba(176,74,60,0.6)',
                padding: '8px 22px', cursor: 'pointer',
                fontFamily: 'inherit', fontSize: 13, letterSpacing: '0.2em'
              }}
            >
              带 林 晚 棠 离 开
            </button>
          </div>
        )}

        <div className="input-row">
          <span className="input-tag input-tag-talk">{S.talkTag}</span>
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            disabled={busy}
            placeholder={busy ? S.inputBusy : S.npcTalkPlaceholder}
            className="input-field"
          />
          <button onClick={send} disabled={busy} className="send-btn">{S.send}</button>
        </div>
        <div className="input-row">
          <span className="input-tag input-tag-act">{S.actTag}</span>
          <input
            value={actionInput}
            onChange={e => setActionInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAction(); } }}
            disabled={busy}
            placeholder={S.dialogueActionPlaceholder}
            className="input-field"
          />
          <button onClick={sendAction} disabled={busy} className="send-btn">{S.action}</button>
        </div>
    </>
  );
};

const wuchangBtn: React.CSSProperties = {
  background: 'transparent',
  color: '#b5a07a',
  border: '1px solid rgba(181,160,122,0.6)',
  padding: '8px 22px',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: '0.2em'
};

const smugglerBtn: React.CSSProperties = {
  background: 'transparent',
  color: '#b5a07a',
  border: '1px solid rgba(181,160,122,0.5)',
  padding: '6px 18px',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 13,
  letterSpacing: '0.15em'
};

// 从玩家恐惧描述里抠出一个颜色词 → RGB → 决定恐怖音的频率与音色
const COLOR_TO_RGB: Record<string, [number, number, number]> = {
  '红': [180, 30, 30],   '红色': [180, 30, 30],
  '黑': [10, 10, 10],    '漆黑': [10, 10, 10],
  '白': [220, 220, 220], '惨白': [220, 220, 220],
  '灰': [120, 120, 120],
  '蓝': [40, 80, 180],   '深蓝': [20, 40, 120],
  '绿': [40, 140, 60],
  '黄': [200, 180, 40],
  '紫': [120, 60, 160],
  '棕': [120, 80, 40],
};
function extractRGB(text: string): [number, number, number] {
  for (const [k, rgb] of Object.entries(COLOR_TO_RGB)) {
    if (text.includes(k)) return rgb;
  }
  return [80, 20, 20]; // 默认：暗红
}

function playFearSound(fearText: string) {
  try {
    const [r, g, b] = extractRGB(fearText);
    const AudioCtx: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // 主振荡：sawtooth, 频率由 R 决定（低频 = 红色 / 沉重）
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(60 + r * 0.4, now);
    osc1.frequency.exponentialRampToValueAtTime(50 + r * 0.2, now + 3);

    // 副振荡：square, 频率高一档，受 B 影响
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(120 + b * 0.6, now);
    osc2.detune.setValueAtTime(20, now);

    // 低通滤波 + LFO 调制
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400 + g * 2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain).connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 3.5);
    osc2.stop(now + 3.5);

    // 3.6s 后关闭 context
    setTimeout(() => ctx.close().catch(() => {}), 3700);
  } catch (e) {
    console.warn('[fear sound] failed:', e);
  }
}

// 视觉变形：把 dialogue-log 染色 + 抖动 + 颜色反转
if (typeof document !== 'undefined' && !document.getElementById('fear-distortion-kf')) {
  const s = document.createElement('style');
  s.id = 'fear-distortion-kf';
  s.textContent = `
    @keyframes fearShake {
      0%, 100% { transform: translate(0, 0); }
      20% { transform: translate(-1px, 1px); }
      40% { transform: translate(1px, -1px); }
      60% { transform: translate(-2px, 0); }
      80% { transform: translate(2px, 1px); }
    }
    .dialogue-log.fear-distortion {
      animation: fearShake 0.18s infinite;
      filter: contrast(1.4) hue-rotate(-15deg) saturate(1.3);
      background: radial-gradient(circle at center, rgba(80,10,10,0.35), rgba(10,0,0,0.5));
    }
  `;
  document.head.appendChild(s);
}
