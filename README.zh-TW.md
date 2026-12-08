# AI Interview Trainer

> 🌐 **說明語言**：[English](./README.md) | **繁體中文**
> 📘 **使用與設定指南**：[English](./docs/USER_GUIDE.md) | [繁體中文](./docs/USER_GUIDE.zh-TW.md) | [简体中文](./docs/USER_GUIDE.zh-CN.md)

開源的 AI 模擬面試官 Web 應用，支援**履歷與職位描述（JD）客製化**、**文字＋語音雙模態互動（含隨時打斷）**、**多語系介面與面試語言即時切換**、**非母語口說強化練習模式**，以及**多款雲端線上大模型自由切換**（MIT 授權）。

---

## 核心特色

- **履歷與 JD 深度客製化 ＋ 多關卡連環面試（含 HR／主管／高層關卡）**：支援上傳 `.pdf`、`.md` 或 `.txt` 履歷（採用純 JS `unpdf` 解析，無須本機二進位依賴），可選**單一關卡**（新增 **HR 初篩與文化／薪資問答**、**用人主管面談**、**高階主管終面**等 8 類關卡）或一鍵套用**多關卡連續通關流程**（如 `HR 初篩 -> 技術深挖 -> 用人主管 -> 高層終面`），支援換關交接、不同關卡專屬音色及分關卡綜合評估。
- **視訊面試臨場室與動態面試官形象**：提供彷彿真實視訊會議的雙欄臨場畫面，每位關卡皆配有專屬**動態 SVG 面試官形象**（隨狀態呈現自然眨眼、專注點頭聆聽、思考眼神、講話光環與隨語速同步的口型動畫），並內建 **進入會議室轉場**、**即時字幕（`CC`）**、選配開啟**候選人自拍鏡頭 PiP（`Camera On/Off`）**、**每題作答節奏計時器（`<90s` 提示與臨場微建議）**與輕量合成**會議提示音（Call SFX）**，同時支援一鍵隱藏/展開視訊畫面。
- **英文預設介面與即時多語切換**：預設以 **English** 啟動，頂部導覽列可一鍵切換 **English**、**繁體中文**、**简体中文** 與 **日本語**。
- **9 種面試語言可選且支援面試中即時切換**：支援 **English**、**繁體中文**、**简体中文**、**日本語**、**한국어**、**Español**、**Français**、**Deutsch** 與 **中英雙語（Bilingual EN + ZH）**，面試開始前與進行中皆可隨時切換。
- **真人擬真語音、播報中即時調速與免持通話對答**：
  - **智慧高擬真語音排序＋逐句串流播報**：瀏覽器模式自動將 `Online (Natural)` / `Neural` / `Google` 音色排在最前，並於 AI 生成第 1 句時即時開講、提前預載下一句。
  - **Gemini 原生神經語音與無縫連貫播報**：切換 TTS 至 **Gemini Neural Voice**（`gemini-2.5-flash-preview-tts`），搭配 PCM 前後靜音裁切、兩段式合句與 `<audio>` 提前預載解碼，大幅消除句與句之間的空白停頓。
  - **Gemini 多模態自動語種辨識與即時救場引導**：在 STT 選擇 **Gemini Multimodal Auto-Detect**，即使在全英文面試中不小心講出中文、中英混說或表示沒聽懂，也會立即辨識並完整記錄，面試官會以擬真口吻引導，畫面同步彈出「**即時救場引導卡**」（題意白話解釋、當下可用救場句、自然改寫示範與一鍵重試）。
  - **播放中即時調整語速**：面試中可隨時透過工具列 `-` / 語速 / `+` 按鈕在 `0.75x`–`1.50x` 間微調，立即生效不斷音。
  - **免持連續自動對答（Hands-Free Call）＋隨時打斷（Barge-in）**：開啟免持通話並自訂停頓秒數（`1.5s` / `2.5s` / `3.5s`），AI 問完自動開麥收音、講完停頓自動送出；播報途中隨時可點擊 **`Interrupt & Speak`**、`Esc` 或語音自動打斷（建議配戴耳機）。
  - 選配支援 **Cloud TTS / Whisper STT**（相容 OpenAI `/audio/speech` 與 `/audio/transcriptions` 端點）。
- **非母語口說強化與表達輔助模式**：
  - **每輪流暢度與表達教練**（`/api/interview/language-coach`）：在回答後非同步評估流暢度，提供更自然的改寫示範與「原表達 → 升級片語」母語解說。
  - **即時「怎麼說」助手**（`/api/interview/express-helper`）：輸入母語想法即可產生 3 種適合口說的道地表達與核心領域詞彙，支援一鍵填入回答。
  - **按需翻譯與慢速跟讀**：提供面試官題目翻譯（`/api/interview/translate`）、`0.8x` 慢速影子跟讀播放、面試後口說專項評估，以及可反覆跟讀的本機 **句庫（Phrases）**。
- **僅限雲端線上大模型（不使用本機模型）**：
  - **Google Gemini**（`gemini-3.5-flash-lite`、`gemini-3.5-flash`、`gemini-flash-latest`）
  - **OpenAI**（`gpt-4o-mini`、`gpt-4o`、`o3-mini`）
  - **Anthropic Claude**（`claude-sonnet-4-20250514`、`claude-3-5-haiku-latest`）
  - **OpenAI 相容雲端端點**：內建 DeepSeek、OpenRouter、Groq、通義千問（DashScope）、矽基流動（SiliconFlow）、Moonshot Kimi、xAI Grok 及任意公開 `https://` 自訂端點。
- **結構化評估報告、完整對答與 AI 提示回顧**：產出 0–100 綜合評分、錄用建議、五維能力分析、亮點與改進建議、逐題覆盤，並在報告與歷史紀錄中永久保留**完整逐字對答、AI 回答提示、翻譯與每輪口說教練建議（支援 1x/0.8x 重播與句庫收藏）**，同時支援一鍵匯出完整 Markdown。
- **開源合規與安全防護**：MIT 授權，伺服器端強制校驗僅允許公開 `https://` 端點（阻斷 `localhost` 與私有內網），BYOK 金鑰僅儲存於瀏覽器 `localStorage`，不寫入 Git 倉庫。

---

## 支援的雲端線上模型

| 服務商 | 協定 | 預設 Base URL | 常見模型範例 |
| --- | --- | --- | --- |
| Google Gemini | Gemini REST + SSE | `https://generativelanguage.googleapis.com/v1beta` | `gemini-3.5-flash-lite`, `gemini-3.5-flash` |
| OpenAI | Chat Completions + SSE | `https://api.openai.com/v1` | `gpt-4o-mini`, `gpt-4o`, `o3-mini` |
| Anthropic | Messages API + SSE | `https://api.anthropic.com/v1` | `claude-sonnet-4-20250514`, `claude-3-5-haiku-latest` |
| OpenAI 相容端點 | Chat Completions + SSE | DeepSeek / OpenRouter / Groq / Qwen / SiliconFlow / 自訂 HTTPS | `deepseek-chat`, `qwen-plus` 等 |

---

## 快速開始

### 1. 下載專案並安裝依賴

```bash
git clone https://github.com/ekids9702122935/ai_interview_trainer.git
cd ai_interview_trainer
npm install
```

### 2. 設定模型金鑰（二選一）

- **方式 A — 瀏覽器端 BYOK（推薦）**：啟動應用後點擊右上角 **`Configure Model`（設定雲端模型）**，選擇服務商並輸入 API Key（僅儲存於本機瀏覽器 `localStorage`）。
- **方式 B — 伺服器環境變數**：複製 `.env.example` 為 `.env.local` 並填入對應金鑰：

```bash
cp .env.example .env.local
```

> 請勿將 `.env.local` 提交到 Git 倉庫。

### 3. 啟動開發伺服器

```bash
npm run dev
```

開啟桌面版 **Chrome** 或 **Edge** 瀏覽 [http://localhost:3000](http://localhost:3000) 以獲得完整 Web Speech API 語音體驗。詳細設定與實戰教學請參閱 [繁體中文使用與設定指南](./docs/USER_GUIDE.zh-TW.md)。

---

## 常用指令

```bash
npm run dev        # 啟動 Next.js 開發伺服器
npm run typecheck  # 執行 TypeScript 型別檢查
npm run lint       # 執行 ESLint 規範檢查
npm test           # 執行 Vitest 單元測試
npm run build      # 建置正式環境產物
```

---

## 技術架構

- **前端框架**：Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + Lucide Icons
- **多語系架構**：`src/lib/i18n/` 強型別字典系統（預設 `en`，內建 `zh-TW`、`zh-CN`、`ja`）
- **語音能力**：瀏覽器 Web Speech API（`SpeechRecognition` + `speechSynthesis`）+ 選配 `/api/voice/tts` 與 `/api/voice/stt` 雲端代理
- **後端路由代理**：Next.js Route Handlers 統一轉發雲端 API 並執行公開 HTTPS 安全校驗，消除瀏覽器 CORS 問題
- **PDF 履歷解析**：`unpdf`（純 JS 實作，無須本機二進位依賴）

---

## 授權條款

[MIT](./LICENSE)
