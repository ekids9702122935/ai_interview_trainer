# AI Interview Trainer 使用与配置指南（简体中文）

> 语言版本：[English](./USER_GUIDE.md) | [繁體中文](./USER_GUIDE.zh-TW.md) | **简体中文** | [README (English)](../README.md) | [專案首頁 (繁體中文)](../README.zh-TW.md)

本指南将带你从零完成环境准备、云端大模型与语音配置，并掌握简历/岗位定制、**随时语音打断（Barge-in）**及**非母语口语强化练习模式**的完整使用流程。

> **界面语言说明**：应用默认以 **英文（English）** 启动，同时支持实时切换界面语言。下文会以 **`英文默认标签（中文界面标签）`** 的形式对照标注按钮与选项名称，方便你在任意语言界面下操作。

---

## 目录

1. [环境准备与本地启动](#1-环境准备与本地启动)
2. [步骤一：切换界面语言与接入云端大模型（必做）](#2-步骤一切换界面语言与接入云端大模型必做)
3. [步骤二：配置语音识别、语音朗读与随时打断（Barge-in）](#3-步骤二配置语音识别语音朗读与随时打断barge-in)
4. [步骤三：配置简历、目标岗位与非母语练习模式](#4-步骤三配置简历目标岗位与非母语练习模式)
5. [步骤四：模拟面试间实操指南](#5-步骤四模拟面试间实操指南)
6. [步骤五：查看评估报告、导出与高频句库跟读](#6-步骤五查看评估报告导出与高频句库跟读)
7. [常见问题排查（FAQ）](#7-常见问题排查faq)
8. [GitHub 开源上传前检查清单](#8-github-开源上传前检查清单)

---

## 1. 环境准备与本地启动

### 运行环境要求
- **Node.js**：推荐 `v20` 或 `v22`（内置 `fetch` 与现代 Web API 兼容性最好）
- **浏览器**：桌面端 **Google Chrome** 或 **Microsoft Edge**（内置 Web Speech API 语音识别与语音合成支持最完整；其他浏览器可正常打字或配合云端 Whisper/TTS 使用）

### 启动步骤
在项目根目录 `ai_interview_trainer` 下依次执行：

```bash
# 1. 安装依赖（首次运行）
npm install

# 2. 启动开发服务器
npm run dev
```

启动完成后，在浏览器打开 [http://localhost:3000](http://localhost:3000)。

---

## 2. 步骤一：切换界面语言与接入云端大模型（必做）

本系统**仅支持联网 HTTPS 云端大模型**（不连接本地模型）。完成模型配置后才能开始生成面试问题与评估报告。

### 2.1 切换界面显示语言（可选）
页面右上角地球图标旁的下拉框默认显示 **`English`**：
- 可随时切换为 **`English`**、**`繁體中文`**、**`简体中文`** 或 **`日本語`**。
- 界面语言偏好会自动保存在浏览器 `localStorage` 中，**不会影响**模拟面试本身使用的语言。

### 2.2 配置大模型（二选一）

#### 方式 A：在网页界面中配置（BYOK，推荐）
1. 点击页面右上角带状态圆点的 **`Configure Model`（配置云端模型）** 按钮，打开 **`Model & Voice Settings`（模型与语音设置）** 弹窗。
2. 在 **`Online Cloud LLMs`（在线大模型接入）** 标签页选择你的云端服务商：
   - **Google Gemini**：默认端点 `https://generativelanguage.googleapis.com/v1beta`，可选 `gemini-3.5-flash-lite`、`gemini-3.5-flash`、`gemini-flash-latest` 等（支持 `AIza...` 与 `AQ....` 密钥）。
   - **OpenAI**：默认端点 `https://api.openai.com/v1`，可选 `gpt-4o-mini`、`gpt-4o`、`o3-mini` 等。
   - **Anthropic Claude**：默认端点 `https://api.anthropic.com/v1`，可选 `claude-sonnet-4-20250514`、`claude-3-5-haiku-latest` 等。
   - **OpenAI-Compatible Cloud API（OpenAI 兼容云端接口）**：内置 **DeepSeek**、**OpenRouter**、**Groq Cloud**、**Qwen (DashScope)**、**SiliconFlow**、**Moonshot Kimi**、**xAI Grok** 预设，也可选择 **`Custom HTTPS Cloud Endpoint`** 填入任意公开 `https://` 在线模型端点。
3. 在 **`Model ID`（模型 ID）** 点击推荐模型标签或手动输入模型名称。
4. 在 **`API Key (BYOK)`** 填入对应服务商密钥。
5. 点击 **`Test Cloud Connection`（测试云端连接）**，确认出现绿色的 `Connected (...)` 延迟提示后，点击右下角 **`Save Settings`（保存配置）**。
   - 此时右上角状态圆点会变为绿色，表示可以开始面试。

#### 方式 B：通过服务端环境变量配置（`.env.local`）
如果你准备自己部署或不想在浏览器输入 Key：
1. 复制项目根目录的 [`.env.example`](../.env.example) 为 `.env.local`：
   ```bash
   cp .env.example .env.local
   ```
2. 填入对应服务商密钥，例如：
   ```env
   GEMINI_API_KEY=your_gemini_key_here
   OPENAI_API_KEY=your_openai_key_here
   ANTHROPIC_API_KEY=your_anthropic_key_here
   ```
   如使用 DeepSeek 等兼容服务商，可填写：
   ```env
   OPENAI_COMPATIBLE_API_KEY=your_key_here
   OPENAI_COMPATIBLE_BASE_URL=https://api.deepseek.com/v1
   OPENAI_COMPATIBLE_MODEL=deepseek-chat
   ```
3. 重启 `npm run dev` 后，设置弹窗中对应服务商卡片会显示 **`.env set`（.env 已配）** 标签。

> **安全机制说明**：
> - 浏览器填写的 API Key 仅保存在当前浏览器 `localStorage`，通过同源 `/api/*` 转发给云端大模型以解决跨域问题，服务端不会落盘或记录密钥（Gemini Key 通过 `x-goog-api-key` 请求头传递）。
> - 服务端强制校验仅允许公开 `https://` 地址，自动拦截 `http://`、`localhost` 与内网 IP。

---

## 3. 步骤二：配置语音识别、语音朗读与随时打断（Barge-in）

打开 **`Configure Model`（配置云端模型）** -> 切换到 **`Voice Input & Speech`（语音识别与朗读）** 标签页：

### 3.1 语音引擎选择
- **语音识别引擎 `Speech-to-Text Engine (STT)`**：
  - **默认 `Browser Web Speech API`**：免费且实时显示字幕（仅锁定当前面试语种），推荐桌面端 Chrome / Edge。
  - **推荐 `Gemini Multimodal Auto-Detect`（多模态自动语种识别）**：专为非母语实战设计，复用现有 Gemini API Key 并内置免提静音自动停录；即使在全英文面试中**不小心开口讲中文、中英混说或卡住表达**，系统都会如实识别记录并标注，面试官会以真实面试方式换句简单英文引导，同时界面自动弹出**“即时救场引导卡”**（用母语解释题干含义、提供当场救场句及一键填入重说）。
  - **可选 `Cloud Whisper STT`**：使用录音上传到兼容 OpenAI `/audio/transcriptions` 的云端接口。
- **语音合成引擎 `Text-to-Speech Engine (TTS)`**：
  - **默认 `Browser Neural/System Voices`**：免费且自动将浏览器中的 `Online (Natural)` / `Neural` / `Google` 等拟真音色排在最前；推荐使用桌面版 **Microsoft Edge** 获得免费微软自然人声。
  - **推荐 `Gemini Neural Voice`（原生真人神经语音）**：直接复用现有的 Gemini API Key 调用 `gemini-2.5-flash-preview-tts`，结合 PCM 前后静音裁剪、两段式合句与背景 `<audio>` 提前预加载解码，大幅消除句与句之间的空白停顿。
  - **可选 `Cloud Neural TTS`**：兼容 OpenAI `/audio/speech` 接口（需填写 `Cloud Voice API Key` 或复用 OpenAI Key）。

### 3.2 交互、通话对答与打断开关
- **`Auto-speak interviewer questions`（自动语音朗读提问）**：面试官流式生成每个完整句子即实时开讲并预加载下一句，显著降低延迟。
- **`Auto-send after silence`（停顿后自动发送回答）**：可设置停顿 **`1.5s` / `2.5s` / `3.5s`**（默认 `2.5s`）后自动提交本轮回答。
- **`Hands-free continuous call mode`（免提通话连续自动对答）**：面试室顶部也提供 **`Hands-Free Call`** 快捷开关。开启后 AI 说完自动开麦收音，你讲完停顿即自动发送并继续对话，模拟真实电话/视频面试。
- **`Hands-free voice barge-in`（免提语音自动打断）**：面试官播报时检测到你开口说话即自动停止 AI 朗读并开启麦克风录音。**使用该开关时请务必佩戴耳机**，避免扬声器外放声音触发麦克风误打断。
- **`Speech Rate`（朗读语速）**：支持 **`0.75x` – `1.50x`** 调节；**在播放语音的过程中，可直接点击工具栏 `-` / `+` 实时调整语速**，无需中断重播。非母语练习初期建议设为 `0.85x` – `0.95x`。

调整完成后点击 **`Save Settings`（保存配置）**。

---

## 4. 步骤三：配置简历、目标岗位与非母语练习模式

回到主界面 **`Setup`（面试配置）**：

### 4.1 快速试用或导入简历
- **快速体验**：点击右上角的 **`Quick sample`（快速试用示例）**（`Frontend` / `Backend` / `AI PM`），一键填入示例简历与岗位描述。
- **使用个人简历**：
  - 点击或拖拽上传 **`.pdf` / `.md` / `.txt`** 文件（最大 5 MB，纯 JS 解析，无需本地插件）；如为扫描版图片 PDF，请直接复制文字粘贴到下方文本框。

### 4.2 设定目标岗位与面试官参数
- **`Target Role *`（目标岗位名称）**：必填，例如 `Senior Frontend Engineer` 或 `Product Manager`。
- **`Target Company / Team`（目标公司/团队背景）**：选填，帮助面试官贴近业务语境提问。
- **`Seniority Level`（目标职级）**：`Intern` / `Junior` / `Mid-level` / `Senior` / `Staff / Principal`。
- **`Interview Type`（面试类型）**：**HR 初筛与文化/薪资问答**（含求职动机、离职原因、到岗时间、期望薪资及反问 HR）、技术深度深挖、系统设计、行为面试（STAR）、**用人主管面谈**、产品与业务分析、**高层/终面评估**、综合能力面。
- **`Multi-Stage Loop`（多关卡连续通关）**：可切换为真实企业连环面试模式，一键套用“标准三关（HR → 技术 → 主管）”或“完整四关”，也可自定义增删/排序关卡及轮次；进入面试间后可在顶部关卡条点击 **`进入下一关`** 无缝交接给下一位面试官与专属音色，并在报告中获得分关卡总结。
- **`Interviewer Style`（面试官风格）**：温和引导型、专业严谨型、压力追问型。
- **`Interview Language`（面试语言）**：支持 9 种选项：
  `English`、`繁體中文`、`简体中文`、`日本語`、`한국어`、`Español`、`Français`、`Deutsch`、`Bilingual (EN + ZH)`。
- **`Planned Rounds`（计划轮次）**：`3 / 5 / 6 / 8 / 12` 轮。
- **`Job Description (JD)`（目标岗位描述）**：建议贴入真实招聘 JD，面试官会自动比对简历与 JD 缺口进行追问。

### 4.3 典型场景：非母语者练全英文（或其他外语）面试
如果你母语是中文，准备面试全英文（或日语等外语）岗位，强烈推荐做如下配置：
1. 将 **`Interview Language`（面试语言）** 设为 **`English`**（或目标面试语言）。
2. 在右侧下方 **`Non-Native Speaker Practice Mode`（非母语口语强化练习模式）** 卡片中勾选 **`Enable Non-Native Coaching`（开启非母语口语辅助）**。
3. 将 **`Your Native / Support Language`（你的母语/辅助语言）** 设为 **`繁體中文 (Traditional)`** 或 **`简体中文 (Chinese)`**。
4. 保持勾选 **`Auto-coach phrasing after each reply`（每次回答后自动生成表达润色建议）**。

确认无误后，点击右下角 **`Start Mock Interview`（开始模拟面试）** 进入面试间。

---

## 5. 步骤四：模拟面试间实操指南

进入面试间后，AI 面试官会自动做简短开场并提出第一个问题。

### 5.1 随时打断面试官（Barge-in）
无论面试官正在语音朗读还是仍在流式输出文字，你都可以随时打断：
1. **点击状态栏的红色 `Interrupt & Speak`（打断并说话）按钮**：立即停止播报并中止流式生成，同时开启麦克风录音。
2. **直接点击左下角麦克风按钮**：同样会立即打断 AI 并进入语音录入。
3. **按键盘 `Esc` 键**：立即停止当前 AI 语音播报与流式生成（已输出的部分文本会保留 `[interrupted]` 标记）。
4. **直接输入文字并按 `Enter` 发送**：系统会先优雅中止 AI 当前输出并直接提交你的回答。
5. **开启免提语音打断**：点击工具栏 **`Voice Barge-In On`（自动打断已开）** 并戴上耳机，开口说话即可自动切入你的语音输入。

### 5.2 文字 + 语音混合输入
- 点击左下角麦克风开始说话，页面会实时显示 `Listening...` 识别字幕，识别确认的文字会追加到下方输入框中。
- 你可以先用语音口述大半段，再**用键盘手动修改误识别的专有名词**后按 `Enter` 发送（`Shift + Enter` 换行）。

### 5.3 面试中实时切换语言与语速
- **切换面试语言**：在顶部工具栏下拉选择 **`Interview language`（面试语言）**，切换后无需重启面试，AI 面试官、语音识别语言和朗读音色会从下一句起立即切换。
- **快速调节语速**：点击工具栏 **`Speed: 0.8x / 0.95x / 1.1x`** 在三种常用语速间一键循环切换。

### 5.4 非母语练习辅助工具（开启 `Coach On` 后可用）
1. **每轮自动表达润色卡片（`Non-Native Expression Coach`）**：
   - 提交回答后，系统会在后台异步分析（不阻塞面试官继续提问），随后在你的回答下方展示：
     - **流畅度评分**（`Fluency X/100`）
     - **更地道的完整改写示范**（`More Natural Version`）——支持 **`1x`** 原速听、**`0.8x`** 慢速影子跟读、**`Save`（收藏句库）**
     - **单词与短语升级建议**（`原表达 → 升级表达` + 中文解释）
2. **实时“怎么说”表达助手（`How to Say...` / `怎么说...`）**：
   - 想表达某个技术方案或项目成果却一时卡词时，点击工具栏 **`How to Say...`** 打开快捷抽屉，直接输入中文想法（如“我通过虚拟列表把长文档卡顿降低了80%”）或粗糙英文草稿，点击 **`Generate Phrases`** 即可得到 3 种地道口语表达与专业词汇。
   - 点击 **`1x` / `0.8x`** 试听，点击 **`Insert`（填入回答）** 直接填入输入框，或点击 **`Save`** 存进句库。
3. **面试官问题按需翻译（`Translate`）**：
   - 没听清或不确定长句意思时，点击面试官气泡上的 **`Translate`（翻译）**，即可查看中文参考译文与核心术语解释；也可点击 **`0.8x`** 慢速再听一遍原句。
4. **思路卡壳提示（`Answer Hint`）**：
   - 遇到难答的问题时点击工具栏 **`Answer Hint`（回答提示）**，获取 2~3 条作答方向与英文开头短语提示，而不是死板逐字稿。

---

## 6. 步骤五：查看评估报告、导出与高频句库跟读

### 6.1 生成评估报告
当达到计划轮次或你想提前结束时，点击右上角绿色 **`End & Evaluate`（结束并生成报告）** 按钮：
- 查看 **0–100 综合评分**、**录用建议**（`Strong Hire` / `Hire` / `Lean Hire` / `No Hire`）、**五维能力柱状图**、**亮点与改进建议**以及**逐题复盘**。
- 如开启了非母语练习模式，报告还会额外生成 **`Non-Native Fluency & Expression Coaching`（非母语口语流畅度与表达专项复盘）**，包含口语流畅度、词汇精准度、语法清晰度评分与重点表达升级清单（支持 `1x` / `0.8x` 跟读与一键收藏）。
- 在报告页下方（或点击顶部 **`完整问答与 AI 提示回顾`**）可完整查看本场**逐字问答对话、请求过的 AI 回答提示、题目翻译与每轮即时救场/口语润色指导**，并可筛选“仅看含 AI 提示/教练”与随时 `1x` / `0.8x` 重听收藏。
- 点击 **`Export Markdown`（导出 Markdown 报告）** 可导出包含完整逐字稿及每轮 AI 提示的 `.md` 复盘文件，所有记录均自动保存在 **`History`（历史）** 页面。

### 6.2 使用高频表达句库（`Phrases` / `句库`）
点击顶部导航栏 **`Phrases (N)`（句库）**：
- 这里汇集了你在面试中和报告里收藏的所有地道表达与专业短语。
- 可随时点击 **`Listen 1x`（1x 朗读）** 与 **`Shadow 0.8x`（0.8x 跟读）** 反复大声跟读内化；熟练掌握后点击 **`Remove`（移除）** 清理。

---

## 7. 常见问题排查（FAQ）

1. **点击开始面试时弹窗提示未配置模型？**
   - 请先打开 **`Configure Model`（配置云端模型）**，填写有效 API Key 并点击 **`Test Cloud Connection`** 确认返回 `Connected`。
2. **浏览器点击麦克风提示不支持或无反应？**
   - `Web Speech API` 语音识别依赖浏览器支持，请使用桌面版 **Chrome** 或 **Edge**，并在地址栏授予麦克风权限。如果处于无法连接浏览器内置语音服务的网络环境，可在设置中将 STT 切换为 **`Cloud Whisper STT`**，或直接使用打字输入。
3. **开启免提语音自动打断（`Hands-free voice barge-in`）后经常自己打断自己？**
   - 当电脑外放声音较大时，麦克风可能拾取到 AI 自己的朗读声。请**佩戴耳机**后再开启免提自动打断，或在日常外放场景关闭该开关，改用 **`Interrupt & Speak`** 按钮或 `Esc` 键手动打断。
4. **上传 PDF 简历提示无法提取文字？**
   - 纯扫描图片版 PDF 不含文本层。建议直接复制 PDF 中的文字粘贴到左侧简历框，或导出为 `.md` / `.txt` 后上传。
5. **在 Settings 填写自定义 Base URL 报错？**
   - 出于开源安全设计，系统禁止 `http://`、`localhost`、局域网/私有 IP 及本地模型端口，请填写公开的 `https://` 云端大模型服务端点。

---

## 8. GitHub 开源上传前检查清单

准备将项目推送到 GitHub 前，可确认以下事项：
- **密钥隔离**：不要创建包含真实密钥的 `.env` 或 `.env.local` 并提交（[`.gitignore`](../.gitignore) 已默认忽略 `.env*`，仅保留空白模板 [`.env.example`](../.env.example)）。
- **自动化验证**：在提交前运行全套校验确保 CI 通过：
  ```bash
  npm run typecheck
  npm run lint
  npm test
  npm run build
  ```
- **开源协议**：项目已内置 MIT 协议 [`LICENSE`](../LICENSE)、安全说明 [`SECURITY.md`](../SECURITY.md)、贡献指南 [`CONTRIBUTING.md`](../CONTRIBUTING.md) 与 GitHub Actions CI 工作流 [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)。
