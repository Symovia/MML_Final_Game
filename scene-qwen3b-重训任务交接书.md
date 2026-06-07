# scene-qwen3b 重训任务交接书

> **接手方**: Claude（另一实例）
> **执行机器**: 你被部署到的训练机（项目根目录 `E:\Text Model\`，存在 RTX 5060 Mobile 8GB）
> **签发日期**: 2026-06
> **预计 wall-clock**: 1.5 小时（数据生成 30 min + 训练 50 min + 量化+部署 10 min + 测试 10 min）

---

## 0. TL;DR · 一句话任务

**用同一套现有训练管线 + 同一组超参，把训练语料从「灰路」整套替换为「黄泉路·主道」，重新训练并以同名 `scene-qwen3b` 重新部署到 Ollama。模型必须保持中英双语，且严格遵守新的禁词清单。**

---

## 1. 接手前置确认（开工前检查）

### 1.1 环境

```powershell
conda env list                     # 应当有 tmodel
where ollama                       # 应当能找到
where nvidia-smi                   # 5060 Mobile 应当可见
nvidia-smi                         # VRAM 8GB
```

### 1.2 文件结构

按 `E:\Text Model\CLAUDE.md` 第 87 行起的"文件结构"应当存在。如果有缺失项停下汇报。

### 1.3 当前 Ollama 状态

```powershell
ollama list
```

应该能看到 `scene-qwen3b`（灰路版）。**这就是你要替换的目标**。

### 1.4 备份旧成果（强烈建议）

执行以下命令在开工前备份，万一新训练出问题可以回滚：

```powershell
cp -r "E:\Text Model\models\lora\final" "E:\Text Model\models\lora\v_huilu_backup"
cp "E:\Text Model\gguf\qwen3b-scene-q4_k_m.gguf" "E:\Text Model\gguf\qwen3b-scene-q4_k_m_huilu_backup.gguf"
```

---

## 2. 输入文件（你需要的所有素材）

### 2.1 项目说明文档（已存在）

`E:\Text Model\CLAUDE.md` — 含完整训练管线说明、重训配方、已知坑、超参。**这是你的主参考。**

### 2.2 新语料原稿（需要你创建）

把本文件第 8 节的【新语料原稿】整段内容保存到：

```
E:\Text Model\data\raw\黄泉路-主道.txt
```

UTF-8，无 BOM，换行 LF 或 CRLF 都行。

### 2.3 删除旧原稿

```powershell
rm "E:\Text Model\data\raw\灰路.txt"      # 或重命名为 灰路.txt.bak
```

避免 01_generate_data.py 读到旧设定。

---

## 3. 关键变更点 vs 上一版

| 项 | 灰路版（旧） | 黄泉路·主道版（新） |
|---|---|---|
| 世界设定原稿 | `data/raw/灰路.txt` | `data/raw/黄泉路-主道.txt` |
| 中文样本目标量 | 3000 | **2000**（场景更窄，少量即够） |
| 英文样本目标量 | 600 | **400** |
| 模型名 | `scene-qwen3b` | **保持 `scene-qwen3b`**（覆盖部署，不另起名字） |
| 量化 | Q4_K_M | **保持 Q4_K_M** |
| 超参 | LoRA r=16 α=32 dropout=0.05, lr=2e-4, batch=2, accum=4, epochs=3, max_len=1024 | **全部保持** |
| LoRA targets | q/k/v/o + gate/up/down | **保持** |
| Modelfile | 既有的 | **保持**（system prompt 不动，TEMPLATE 不动） |

**不需要改的脚本**：`02_clean_format.py` / `03_train.py` / `04_merge_lora.py` / `05_convert_gguf.py` / `06_test_inference.py` 全部保持，按现有逻辑执行。

**需要确认的脚本**：`01_generate_data.py` 和 `01b_generate_english.py` 读取 `data/raw/*.txt` 作为世界设定来源。检查它们是否硬编码了文件名"灰路.txt"——如果是，改成"黄泉路-主道.txt"（或改成 `glob('*.txt')` 通配）。

---

## 4. 执行步骤（按顺序）

### Phase 1 · 准备（5 min）

```powershell
cd "E:\Text Model"

# 备份（见 1.4）
cp -r models\lora\final models\lora\v_huilu_backup
cp gguf\qwen3b-scene-q4_k_m.gguf gguf\qwen3b-scene-q4_k_m_huilu_backup.gguf

# 写入新语料原稿（手动粘贴第 8 节内容到该文件）
notepad data\raw\黄泉路-主道.txt   # 或用 PowerShell Set-Content -Encoding UTF8

# 删除旧原稿
ren data\raw\灰路.txt 灰路.txt.bak

# 清旧 checkpoint + 旧 LoRA（保留 v_huilu_backup）
Remove-Item -Recurse -Force models\lora\checkpoint-*
Remove-Item -Recurse -Force models\lora\final
Remove-Item -Recurse -Force models\merged
```

### Phase 2 · 数据生成（30 min）

```powershell
conda run -n tmodel python scripts/01_generate_data.py --target 2000
conda run -n tmodel python scripts/01b_generate_english.py --target 400
```

预期产出：
- `data/generated/黄泉路-主道.jsonl` 约 1980-2000 条中文
- `data/generated/黄泉路-主道_en.jsonl` 约 390-400 条英文

> **如果脚本生成的 jsonl 文件名是写死的（比如还在写"灰路.jsonl"），停下来改脚本里的文件名常量再继续。**

### Phase 3 · 清洗 + 格式化（2 min）

```powershell
conda run -n tmodel python scripts/02_clean_format.py
```

预期产出：
- `data/final/train.jsonl` ~2300 条
- `data/final/eval.jsonl` ~70 条

### Phase 4 · 训练（约 50 min，5060 Mobile）

```powershell
conda run -n tmodel python scripts/03_train.py
```

监控点：
- 显存占用应当 < 7.5GB（5060 Mobile 上限 8GB）
- train_loss 在 ~0.9 附近收敛是健康的
- eval_loss 接近 train_loss 是健康的（差距 > 0.3 说明过拟合）

### Phase 5 · 合并 LoRA → fp16（5 min）

```powershell
conda run -n tmodel python scripts/04_merge_lora.py
```

产出 `models/merged/`（fp16 ~6GB）

### Phase 6 · 转 GGUF + 量化（5 min）

```powershell
cd E:\llama.cpp-src
conda run -n tmodel python convert_hf_to_gguf.py `
  "E:\Text Model\models\merged" `
  --outfile "E:\Text Model\gguf\qwen3b-scene-f16.gguf" `
  --outtype f16

E:\llama.cpp\llama-quantize.exe `
  "E:\Text Model\gguf\qwen3b-scene-f16.gguf" `
  "E:\Text Model\gguf\qwen3b-scene-q4_k_m.gguf" `
  Q4_K_M
```

### Phase 7 · 重新部署到 Ollama（1 min）

```powershell
ollama rm scene-qwen3b
ollama create scene-qwen3b -f "E:\Text Model\Modelfile"
ollama list                       # 确认存在
```

### Phase 8 · 验收测试（10 min）

```powershell
conda run -n tmodel python scripts/06_test_inference.py
```

按第 5 节验收标准检查 6 个样本。

---

## 5. 验收标准（每条都要满足）

跑 `06_test_inference.py`，6 个样本逐一检查：

### ✅ 必须通过

- [ ] **样本引用了主道的具体元素**：灰土路 / 雾 / 枯树 / 青黑色碎石 / 远处过客 / 雾里浮起的旧物
- [ ] **遵守 5 条核心法则**：颜色被同化 / 声音被吸收 / 距离失真 / 扰动归位 / 时间凝滞——每条 result 至少体现 1 条
- [ ] **输入中文回中文**，**输入英文回英文**——绝不混用
- [ ] **回复长度**：中文 80–200 字，英文 60–150 词

### ❌ 必须没有

以下任何关键词出现在 6 个样本任意一条里，**判定不合格**：

- 任何具体 NPC 称呼：老人 / 婆婆 / 小女孩 / 瘦子 / 灰袍 / 蛇头 / 老乞丐 / 林晚棠 / 沈渡 / 老人 / grandmother / old man / thin man / grey-robed
- 任何其它场景：古槐 / 树根 / 岔道 / 磨光石 / 青石 / 石水缸 / 旷野 / 灰白空地 / 矮屋 / 灰碗 / ancient pagoda / tree root / side path / stone urn / wilderness / low huts / grey bowl
- 任何剧情物件：发簪 / 船票 / 戒指 / 火锅 / 契约 / hairpin / boat ticket / wedding ring / hotpot / contract
- 任何"出口/通道/门"：转生门 / 往生门 / 岔道入口 / rebirth gate / portal
- 任何具体时间数字：11:30 / 12:00 / 半小时 / 五分钟 / 11:30 / midnight / half an hour

### ❌ 退化信号

- 输出包含"这是一个故事…""作为 AI 模型…""我无法…"——meta 评论，说明 Modelfile TEMPLATE 没生效
- 输出是数学题/无关 QA/接龙——基座知识泄漏
- 中英混杂同一条回答里——双语训练失败

**任何一项不合格**：先尝试调温度（0.6–0.9）+ 重抽 3 次；如果仍然系统性出错，回报给上游决策方，**不要自行改超参或改语料**。

---

## 6. 已知坑（从原 CLAUDE.md 第 148 节抄过来，照单全收）

1. **Ollama 必须显式给 ChatML TEMPLATE**。GGUF 内嵌的 Qwen2.5 chat_template 含 tool 调用逻辑，Ollama 解析不完整 → 退化为"续写模式"。Modelfile 的 TEMPLATE 块必须完整。**这次重训不动 Modelfile**，因为基座没换，原 TEMPLATE 仍然有效。

2. **Windows + Git Bash 中文编码**：`llama-cli -p "中文"` 会被 GBK 化。验收测试必须走 Ollama 或 Python requests，不要走 llama-cli。

3. **trl 1.5 API**：`SFTTrainer(tokenizer=...)` → `processing_class=`；`SFTConfig(max_seq_length=...)` → `max_length=`。`03_train.py` 应该已经修过。

4. **transformers 5.x 的 apply_chat_template** 返回 BatchEncoding 而非 Tensor。

5. **DeepSeek 单批生成 ~20 条** 是甜点。30+ 会偷懒/重复/截断。target=2000 实际拿到 1980-2000 是正常的，**别强求**。

6. **conda run 不支持多行 -c 参数**（Windows 上 newline-in-args 报 AssertionError）。

7. **生成 jsonl 比 target 略低** 是正常的，不要 retry 凑数。

---

## 7. 训完后向上游汇报

把以下信息汇报回去（拷给委托方 Claude）：

```
[完成报告]

数据规模:
- train.jsonl: ____ 条
- eval.jsonl: ____ 条
- 中文 / 英文比例: ____ / ____

训练指标:
- train_loss (final): ____
- eval_loss (final): ____
- token accuracy: ____
- wall-clock: ____ 分钟

部署:
- GGUF 大小: ____ MB
- Ollama 模型名: scene-qwen3b
- ollama list 输出截图（可选）

验收 6 样本测试:
- 通过 / 不通过: ____
- 禁词命中: 0 条 / ____ 条
- 中文→中文: ____ / 6
- 英文→英文: ____ / 6
- 退化样本: ____ 条

如有异常: ____
```

---

## 8. 新语料原稿（写到 `E:\Text Model\data\raw\黄泉路-主道.txt`）

将以下内容**完整**粘贴到该文件：

```
黄泉路 · 主道（世界设定）

【核心法则 — 必须满足】

1. 颜色被同化：血滴几秒变灰，外来颜色（衣服、皮肤血色、随身物的色）会被路面与雾慢慢吞噬。鲜艳的东西暴露在空气里越久越接近灰。

2. 声音被吸收：没有回声，呼喊落下去就被雾吃掉，像撞软泥；脚步落地无声。你能听见的只有自己肺里的气和心跳。

3. 距离失真：你能看见远处的轮廓，但不管走多远，它们的大小几乎不变。身后走过的路会被雾慢慢吞没，回头看不见来时的痕迹。

4. 扰动必归位：踢起的灰、扯起的雾、被你踢动的碎石——几个呼吸之后都缓慢回到原样，仿佛被无形的手轻轻按回去。

5. 时间凝滞：天色不变，温度恒定。但你心里清楚地知道"快到了"——这种紧迫感不来自外界，来自你身体里某种快要熄灭的东西。

【主要环境】

- 路面：一条没有尽头的灰土路。干裂的黄土夹着青黑色碎石。路面上偶有模糊的凹痕，似云纹似水纹，看不清是被什么压出来的。

- 雾：贴着地面爬，浓得吞掉你的脚踝以下——你看不见自己的鞋。雾不是普通的水雾，它有重量，有黏性，碰到东西会慢慢爬上去再退回来。雾里偶尔会浮起一截红线、一只破布鞋、一封折角的信，停一会儿，又被雾轻轻收回去。

- 枯树：路的两侧偶有歪斜的枯树，树皮干裂得像旧报纸，一碰会落屑。没有叶，也没有鸟。

- 空气：低沉的灰天，没有日月，没有明暗交替。空气没有温度，也没有风的方向——除非你扰动它，它才会动一下，然后归位。

- 远处的过客：路上三三两两走过沉默的人影。他们低着头，脚步极慢，方向都朝着同一个深处。他们不是具体的谁，只是这条路上的过客；他们不抬眼，不让路，也不挡你。

【你（主角）在这条路上的特殊】

- 你的灵魂还带着生人的颜色：衣服还是原色，皮肤还有血色。这些颜色正在被环境慢慢同化，但目前仍能被看见。

- 你有心跳。这条路上别的魂没有。心跳能盖过雾的吞没，你听得见自己。

- 你会留下脚印——浅浅的，但能看见。别的魂走过不留痕。

- 你能感觉到时间在走，虽然这里看不见日月。心里的紧迫感是真的。

【路面上能遇到的旧物（细节钩子，描写时可零星引用）】

- 雾里偶尔浮起的旧物：红线、布鞋、折角的信、半张纸、断了的发绳、一颗扣子
- 路面下方似乎压着什么东西，伸手摸不到
- 青黑色碎石里夹杂着几粒颜色更深的，像被烧过
- 干燥的黄土上偶有湿痕，像有谁哭过、又被雾抹去

【禁忌 — 训练语料中绝对不能出现】

以下元素不属于主道，严禁出现在生成的训练对里（无论 action 还是 result）：

- 任何具体 NPC：老人、婆婆、小女孩、瘦子、灰袍人、藏在树后的人，以及任何具名角色
- 任何其他场景：古槐树、树根、岔道、磨光石、青石、石水缸、青灰石缸、旷野、灰白空地、矮屋（这是别的世界的元素，本世界没有）、门窗、灰碗
- 任何会暴露剧情的物件：发簪、船票、契约、戒指、火锅、笔、绘本、米色风衣、高领针织
- 任何"出口/通道/门"：转生门、岔道入口、来时的方向
- 任何具体时间数字：11:30、12:00、半小时、五分钟（紧迫感写"心里的某种东西"即可，不要写钟点）

【描写风格要求】

- 用第二人称"你"
- 短句优先，留白多于堆砌
- 感官细节：视觉/听觉/触觉/温度/气味/重量感，至少占两条
- 必须体现 1-3 条核心法则的作用
- 不写心理活动（"你想……""你以为……"），只写身体感受和场景反应
- 不解释剧情，不预告，不写"忽然有一个老人走过来"这种引入情节的句子
- 单条回答 80–200 字


================================================================
【双语训练 — 给英文数据生成脚本（01b_generate_english.py）使用】
================================================================

本设定原稿用于中文训练对生成。生成英文训练对时，请将整份设定语义等价地翻译为英文使用，并严守以下双语硬规则：

输入语言 = 输出语言。中文 action → 中文 result；English action → English result。绝不混用。
两种语言下，模型遵守同一套核心法则、同一套禁忌、同一种风格。

──── World name (for English data) ────

Huangquan · Main Road （The Underworld Main Road）

──── Core Laws (must hold) ────

1. Color is absorbed: blood turns grey within seconds; outside colors (clothes, flesh tones, possessions) are slowly drained toward grey by the road and the mist.
2. Sound is absorbed: no echo; a shout sinks into the fog like punching soft mud; footsteps land in silence.
3. Distance is distorted: distant shapes never grow as you walk toward them; the road behind you is swallowed by fog and cannot be retraced.
4. Disturbance must return: kicked dust, parted fog, dislodged pebbles — all slowly return to where they were within a few breaths.
5. Time is stagnant: no day, no temperature change. But you carry a private, bodily certainty that "it's almost time."

──── Forbidden in English data (translated black-list) ────

Do not include any of the following in either action or result, no matter how natural the English phrasing seems:

- Any specific NPC (old beggar, old grandmother, little girl, thin man, grey-robed man, anyone hidden behind a tree, any named character)
- Any other scene (ancient pagoda tree / ancient sophora, tree roots, side paths, polished stone, blue stone, stone water tank, grey-blue stone urn, wilderness, grey-white clearing, low huts, doors, windows, grey bowls)
- Any plot-revealing object (hairpin, ferry ticket / boat ticket, contract, wedding ring, hotpot, pen, picture book, beige coat, turtleneck sweater)
- Any "exit / portal / gate" (rebirth gate, side path entrance, the way back)
- Any specific time (11:30, 12:00, "half an hour", "five minutes left") — write the bodily urgency abstractly, never as numerals

──── Style for English answers ────

- Second person "you"
- Short sentences, generous white space
- Sensory details (sight / sound / touch / temperature / smell / weight) — at least two channels per answer
- Must demonstrate 1–3 of the core laws in action
- No inner monologue ("you think…", "you wonder…"), only body sensations and scene reactions
- No plot setup ("suddenly an old man appears" is forbidden)
- 60–150 English words per answer
```

---

## 9. 边界与责任划分

### 你可以自主决定

- 备份 / 删除哪些临时文件
- 显存监控的频率
- 6 验收样本的具体 action 措辞（保持是主道情境内的自由动作即可）
- 训练日志的命名

### 必须停下来汇报、不能自行处理

- 现有脚本里 jsonl 文件名硬编码、需要改源码 → 先汇报
- 验收 6 个样本里 ≥ 2 个出现禁词、退化、语言混杂 → 先汇报，不要自己调超参或重抽
- 显存爆掉、OOM → 先汇报，不要自己减 batch
- DeepSeek API 失败、限流、no_key → 先汇报
- 任何脚本报错而你判断需要改 Python 源码 → 先汇报

### 严禁动的东西

- Modelfile 的 TEMPLATE 块（除非汇报后被授权）
- 基座模型 (Qwen2.5-3B-Instruct) 的版本
- LoRA target modules
- 已经 commit 的 v_huilu_backup（万一回滚）

---

## 10. 给执行 Claude 的最后一句话

> 这是个**纯执行型**任务。原 CLAUDE.md 把管线写得很清楚，你照着跑就行。
>
> 出现意外（脚本 bug / 验收不过 / 显存爆）—— **停下来报告**比"自己想办法救"更重要。
>
> 训完发一条完成报告（按第 7 节模板），任务结束。

---

**文档结束** · 委托方收到完成报告后会接管下游集成。
