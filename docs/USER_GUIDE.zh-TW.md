# AI Interview Trainer 使用與設定指南（繁體中文）

> 語言版本：[English](./USER_GUIDE.md) | **繁體中文** | [简体中文](./USER_GUIDE.zh-CN.md) | [README (English)](../README.md) | [專案首頁 (繁體中文)](../README.zh-TW.md)

本指南將帶你從零完成環境準備、雲端大模型與語音設定，並掌握履歷／職缺客製化、**隨時語音打斷（Barge-in）**以及**非母語口說強化練習模式**的完整使用流程。

> **介面語言說明**：系統預設以 **英文（English）** 啟動，同時支援即時切換介面語言。以下會以 **`英文預設標籤（繁體中文介面標籤）`** 的格式對照標註按鈕與選項，方便你在任何介面語言下快速操作。

---

## 目錄

1. [環境準備與本機啟動](#1-環境準備與本機啟動)
2. [步驟一：切換介面語言與接入雲端大模型（必做）](#2-步驟一切換介面語言與接入雲端大模型必做)
3. [步驟二：設定語音辨識、語音朗讀與隨時打斷（Barge-in）](#3-步驟二設定語音辨識語音朗讀與隨時打斷barge-in)
4. [步驟三：設定履歷、目標職位與非母語練習模式](#4-步驟三設定履歷目標職位與非母語練習模式)
5. [步驟四：模擬面試間實戰操作指南](#5-步驟四模擬面試間實戰操作指南)
6. [步驟五：檢視評估報告、匯出與高頻句庫跟讀](#6-步驟五檢視評估報告匯出與高頻句庫跟讀)
7. [常見問題排解（FAQ）](#7-常見問題排解faq)
8. [GitHub 開源上傳前檢查清單](#8-github-開源上傳前檢查清單)

---

## 1. 環境準備與本機啟動

### 執行環境需求
- **Node.js**：建議 `v20` 或 `v22`（內建 `fetch` 與現代 Web API 相容性最佳）
- **瀏覽器**：桌面版 **Google Chrome** 或 **Microsoft Edge**（內建 Web Speech API 語音辨識與語音合成支援最完整；其他瀏覽器亦可正常打字或搭配雲端 Whisper／TTS 使用）

### 啟動步驟
在專案根目錄 `ai_interview_trainer` 下依序執行：

```bash
# 1. 安裝依賴套件（首次執行）
npm install

# 2. 啟動開發伺服器
npm run dev
```

啟動完成後，在瀏覽器開啟 [http://localhost:3000](http://localhost:3000)。

---

## 2. 步驟一：切換介面語言與接入雲端大模型（必做）

本系統**僅支援聯網 HTTPS 雲端大模型**（不連線本機模型）。完成模型設定後，即可開始產生面試問題與評估報告。

### 2.1 切換介面顯示語言（選填）
頁面右上角地球圖示旁的下拉選單預設顯示 **`English`**：
- 可隨時切換為 **`English`**、**`繁體中文`**、**`简体中文`** 或 **`日本語`**。
- 介面語言偏好會自動儲存在瀏覽器 `localStorage` 中，**不會影響**模擬面試本身使用的語言。

### 2.2 設定大模型（二選一）

#### 方式 A：直接在網頁介面設定（BYOK，推薦）
1. 點擊頁面右上角帶有狀態圓點的 **`Configure Model`（設定雲端模型）** 按鈕，開啟 **`Model & Voice Settings`（模型與語音設定）** 視窗。
2. 在 **`Online Cloud LLMs`（線上大模型接入）** 分頁選擇你的雲端服務商：
   - **Google Gemini**：預設端點 `https://generativelanguage.googleapis.com/v1beta`，可選 `gemini-3.5-flash-lite`、`gemini-3.5-flash`、`gemini-flash-latest` 等（支援 `AIza...` 與 `AQ....` 金鑰）。
   - **OpenAI**：預設端點 `https://api.openai.com/v1`，可選 `gpt-4o-mini`、`gpt-4o`、`o3-mini` 等。
   - **Anthropic Claude**：預設端點 `https://api.anthropic.com/v1`，可選 `claude-sonnet-4-20250514`、`claude-3-5-haiku-latest` 等。
   - **OpenAI-Compatible Cloud API（OpenAI 相容雲端介面）**：內建 **DeepSeek**、**OpenRouter**、**Groq Cloud**、**Qwen (DashScope)**、**SiliconFlow**、**Moonshot Kimi**、**xAI Grok** 預設選項，亦可選擇 **`Custom HTTPS Cloud Endpoint`** 填入任意公開 `https://` 線上模型端點。
3. 在 **`Model ID`（模型 ID）** 點選推薦模型標籤或手動輸入模型名稱。
4. 在 **`API Key (BYOK)`** 欄位填入對應服務商的金鑰。
5. 點擊 **`Test Cloud Connection`（測試雲端連線）**，確認出現綠色的 `Connected (...)` 延遲回應後，點擊右下角 **`Save Settings`（儲存設定）**。
   - 此時右上角狀態圓點會轉為綠色，代表已可開始模擬面試。

#### 方式 B：透過伺服器環境變數設定（`.env.local`）
若你自行架設或不想在瀏覽器中輸入金鑰：
1. 複製專案根目錄的 [`.env.example`](../.env.example) 為 `.env.local`：
   ```bash
   cp .env.example .env.local
   ```
2. 填入對應服務商金鑰，例如：
   ```env
   GEMINI_API_KEY=your_gemini_key_here
   OPENAI_API_KEY=your_openai_key_here
   ANTHROPIC_API_KEY=your_anthropic_key_here
   ```
   若使用 DeepSeek 等相容服務商，可填寫：
   ```env
   OPENAI_COMPATIBLE_API_KEY=your_key_here
   OPENAI_COMPATIBLE_BASE_URL=https://api.deepseek.com/v1
   OPENAI_COMPATIBLE_MODEL=deepseek-chat
   ```
3. 重新啟動 `npm run dev` 後，設定視窗中對應服務商卡片會顯示 **`.env set`（.env 已設定）** 標籤。

> **安全機制說明**：
> - 瀏覽器輸入的 API Key 僅儲存於目前瀏覽器 `localStorage`，經由同源 `/api/*` 轉發至雲端大模型以避開瀏覽器跨來源（CORS）限制，伺服器不會寫入磁碟或記錄金鑰（Gemini Key 透過 `x-goog-api-key` 標頭傳送）。
> - 伺服器端強制校驗僅允許公開 `https://` 位址，自動攔截 `http://`、`localhost` 與內網 IP。

---

## 3. 步驟二：設定語音辨識、語音朗讀與隨時打斷（Barge-in）

開啟 **`Configure Model`（設定雲端模型）** → 切換至 **`Voice Input & Speech`（語音辨識與朗讀）** 分頁：

### 3.1 語音引擎選擇
- **語音辨識引擎 `Speech-to-Text Engine (STT)`**：
  - **預設 `Browser Web Speech API`**：免費且可即時顯示辨識字幕（單一鎖定語種），推薦使用桌面版 Chrome／Edge。
  - **推薦 `Gemini Multimodal Auto-Detect`（多模態自動語種辨識）**：專為非母語實戰設計，沿用現有 Gemini API Key 並支援免持靜音自動停錄；即使在全英文面試中**不小心開口講中文、中英夾雜或卡住詢問意思**，系統皆會如實辨識記錄並標註，面試官會以真實面試方式換句話說引導你，畫面同時自動顯示**「即時救場引導卡」**（解析面試官問意、提供當場救場英文句與一鍵填入重說）。
  - **可選 `Cloud Whisper STT`**：錄音後上傳至相容 OpenAI `/audio/transcriptions` 的雲端介面。
- **語音合成引擎 `Text-to-Speech Engine (TTS)`**：
  - **預設 `Browser Neural/System Voices`**：免費且自動將瀏覽器中的 `Online (Natural)` / `Neural` / `Google` 等擬真音色排在最前；推薦使用桌面版 **Microsoft Edge** 獲取免費微軟自然人聲。
  - **推薦 `Gemini Neural Voice`（原生真人神經語音）**：直接沿用你現有的 Gemini API Key 呼叫 `gemini-2.5-flash-preview-tts`，具備 PCM 靜音裁切、兩段式合句與背景 `<audio>` 提前預載解碼，播放流暢無明顯空白斷點。
  - **可選 `Cloud Neural TTS`**：相容 OpenAI `/audio/speech` 介面（需填寫 `Cloud Voice API Key` 或沿用 OpenAI Key）。

### 3.2 互動、通話對答與打斷開關
- **`Auto-speak interviewer questions`（自動語音朗讀提問）**：面試官串流產生每個完整句子即即時朗讀並預載下一句，大幅縮短等待延遲。
- **`Auto-send after silence`（停頓後自動送出回答）**：可設定停頓 **`1.5s` / `2.5s` / `3.5s`**（預設 `2.5s`）後自動送出本輪回答。
- **`Hands-free continuous call mode`（免持通話連續自動對答）**：面試室頂部亦有 **`Hands-Free Call`** 一鍵開關。開啟後 AI 說完會自動開啟麥克風收音，你講完停頓即自動送出並接續下一輪對話，模擬真實電話／視訊面試。
- **`Hands-free voice barge-in`（免持語音自動打斷）**：面試官朗讀時偵測到你開口說話，即自動停止 AI 朗讀並開啟麥克風錄音。**開啟此功能時請務必配戴耳機**，避免喇叭外放聲音觸發麥克風誤判打斷。
- **`Speech Rate`（朗讀語速）**：支援 **`0.75x` – `1.50x`** 微調；**在面試進行與播報過程中，可直接點擊工具列的 `-` / `+` 即時加減語速**，不必中斷重播。非母語練習初期建議設為 `0.85x` – `0.95x`。

調整完成後點擊 **`Save Settings`（儲存設定）**。

---

## 4. 步驟三：設定履歷、目標職位與非母語練習模式

回到主畫面 **`Setup`（面試設定）**：

### 4.1 快速試用或匯入個人履歷
- **快速體驗**：點擊右上角 **`Quick sample`（快速試用範例）**（`Frontend` / `Backend` / `AI PM`），一鍵帶入範例履歷與職位描述。
- **使用個人履歷**：
  - 點擊或拖曳上傳 **`.pdf` / `.md` / `.txt`** 檔案（上限 5 MB，純 JS 解析，無須本機外掛）；若為掃描圖片型 PDF，請直接複製文字貼至下方文字框。

### 4.2 設定目標職位與面試官參數
- **`Target Role *`（目標職位名稱）**：必填，例如 `Senior Frontend Engineer` 或 `AI Product Manager`。
- **`Target Company / Team`（目標公司／團隊背景）**：選填，協助面試官貼近實際業務情境提問。
- **`Seniority Level`（目標職級）**：`Intern` / `Junior` / `Mid-level` / `Senior` / `Staff / Principal`。
- **`Interview Type`（面試類型）**：**HR 初篩與文化／薪資問答**（含動機、離職原因、到職時間、期望薪資與候選人反問 HR）、技術深度深挖、系統架構設計、行為面試（STAR）、**用人主管面談**、產品與商業分析、**高階主管終面**、綜合能力面試。
- **`Multi-Stage Loop`（多關卡連續通關）**：可切換為企業連環面試模式，一鍵套用「標準三關（HR → 技術 → 主管）」或「完整四關」，亦能自訂新增／刪除／調整關卡順序與每關輪數；進入面試室後可在上方關卡條隨時點擊 **`進入下一關`**，系統自動切換下一位面試官身分、專屬音色並在最終產出分關卡評估總結。
- **`Interviewer Style`（面試官風格）**：溫和引導型、專業嚴謹型、壓力追問型。
- **`Interview Language`（面試語言）**：支援 9 種語言選項：
  `English`、`繁體中文`、`简体中文`、`日本語`、`한국어`、`Español`、`Français`、`Deutsch`、`Bilingual (EN + ZH)`。
- **`Planned Rounds`（預計輪次）**：`3 / 5 / 6 / 8 / 12` 輪。
- **`Job Description (JD)`（目標職位描述）**：建議貼上真實徵才 JD，面試官會自動比對履歷與 JD 缺口展開追問。

### 4.3 典型情境：中文母語者練習全英文（或其他外語）面試
若你母語為中文，想針對全英文（或日文等外語）職缺加強口說流暢度，建議依以下步驟設定：
1. 將 **`Interview Language`（面試語言）** 設為 **`English`**（或目標外語）。
2. 在右側下方 **`Non-Native Speaker Practice Mode`（非母語口說強化練習模式）** 區塊勾選 **`Enable Non-Native Coaching`（開啟非母語口說輔助）**。
3. 將 **`Your Native / Support Language`（你的母語／輔助語言）** 設為 **`繁體中文 (Traditional)`**（或 `简体中文`）。
4. 維持勾選 **`Auto-coach phrasing after each reply`（每次回答後自動產生表達潤飾建議）**。

確認後點擊右下角 **`Start Mock Interview`（開始模擬面試）** 進入面試室。

---

## 5. 步驟四：模擬面試間實戰操作指南

進入面試室後，預設開啟**視訊面試臨場畫面（Video Call Studio）**，AI 面試官會先簡短開場並提出第一個問題。

### 5.0 視訊面試臨場功能（面試官動態形象、自拍鏡與節奏計時）
- **關卡專屬動態面試官**：每個面試類型皆有不同視覺與職稱的動態 SVG 面試官（例如 HR 關為 `Elena Vance · 人資招募夥伴`、技術關為 `Maya Chen · 資深技術面試官`、高層終面為 `Victoria Grant · VP`），會隨狀態自然眨眼、專注點頭聆聽、思考、以及與語速同步的口型動畫。
- **進入會議室轉場與提示音**：開始面試或點擊 **`進入下一關`** 時，會出現面試官進入會議室的過場動畫與柔和會議提示音（可隨時點擊 **`提示音 開/關`** 關閉）。
- **即時字幕（`CC`）與候選人自拍鏡（`開啟鏡頭`）**：畫面底部可開啟即時雙行字幕；若想同時訓練鏡頭感與儀態，可手動點擊 **`開啟鏡頭`** 在右下角 PiP 顯示本機鏡像自拍（純瀏覽器端預覽、不會上傳，無鏡頭或拒絕權限亦可正常練習）。
- **每題作答節奏計時（`Answer Pace`）與臨場微提示**：當你開始說話或輸入草稿時自動計時，提醒你維持 `<90 秒` 黃金節奏、90–150 秒準備收斂、超過 150 秒盡快總結；點擊頂部 **`隱藏視訊`** 可隨時切回純文字對話視野。

### 5.1 隨時打斷面試官（Barge-in）
不論面試官正在語音朗讀，或仍在串流輸出文字，你隨時都可以中斷並搶話回答：
1. **點擊狀態列紅色 `Interrupt & Speak`（打斷並說話）按鈕**：立即停止朗讀與串流產生，並開啟麥克風錄音。
2. **直接點擊左下角麥克風按鈕**：同樣會立即停止 AI 並開始語音辨識。
3. **按下鍵盤 `Esc` 鍵**：立即停止目前 AI 語音播報與文字串流（已產生的部分文字會加上 `[interrupted]` 標記保留在紀錄中）。
4. **直接打字並按 `Enter` 送出**：系統會先中止 AI 目前輸出並直接送出你的文字回答。
5. **啟用免持語音打斷**：點擊工具列 **`Voice Barge-In On`（自動打斷已開）** 並配戴耳機，開口說話即可自動接管輸入。

### 5.2 文字 + 語音混合輸入
- 點擊左下角麥克風開始口說，畫面上會即時顯示 `Listening...` 字幕，確認後的句子會自動附加到下方輸入框。
- 你可以先用語音講完主要內容，再**透過鍵盤微調專有名詞或數據**，最後按 `Enter` 送出（`Shift + Enter` 換行）。

### 5.3 面試中即時切換語言與語速
- **切換面試語言**：在頂部工具列下拉選取 **`Interview language`（面試語言）**，無須重開面試，AI 面試官、語音辨識語言與朗讀音色會自下一句起即時切換。
- **快速切換語速**：點擊工具列 **`Speed: 0.8x / 0.95x / 1.1x`** 在三種常用語速間循環切換。

### 5.4 非母語練習輔助工具（開啟 `Coach On` 後啟用）
1. **每輪自動表達潤飾卡片（`Non-Native Expression Coach`）**：
   - 送出回答後，系統會在背景非同步分析（不阻塞面試官繼續提問），並於你的對話氣泡下方顯示：
     - **流暢度評分**（`Fluency X/100`）
     - **更自然流暢的改寫示範**（`More Natural Version`）——支援 **`1x`** 原速聆聽、**`0.8x`** 慢速影子跟讀、**`Save`（收藏句庫）**
     - **單字與片語升級建議**（`原表達 → 升級表達` + 母語解說）
2. **即時「怎麼說」表達助手（`How to Say...` / `怎麼說...`）**：
   - 遇到想法明確但一時卡詞不知如何用外語表達時，點擊工具列 **`How to Say...`** 開啟快捷抽屜，輸入中文想法或粗略草稿，點擊 **`Generate Phrases`** 即可獲得 3 種自然流暢的面試口說句型與核心詞彙。
   - 支援 **`1x` / `0.8x`** 試聽、**`Insert`（填入回答）** 直接插入輸入框，或 **`Save`** 存進句庫。
3. **面試官題目按需翻譯（`Translate`）**：
   - 沒聽清楚或想確認長難句語意時，點擊面試官訊息上的 **`Translate`（翻譯）**，即可檢視母語譯文與考點術語解析；也可按 **`0.8x`** 慢速重聽原題。
4. **作答思路提示（`Answer Hint`）**：
   - 遇到難題卡住時點擊工具列 **`Answer Hint`（回答提示）**，取得 2～3 個切入角度與常用開場句型，避免死背逐字稿。

---

## 6. 步驟五：檢視評估報告、匯出與高頻句庫跟讀

### 6.1 產生評估報告
完成預定輪次或想隨時結束時，點擊右上角綠色 **`End & Evaluate`（結束並產生報告）** 按鈕：
- 檢視 **0–100 綜合評分**、**錄用建議**（`Strong Hire` / `Hire` / `Lean Hire` / `No Hire`）、**五維能力評估**、**亮點與改進建議**及**逐題覆盤**。
- 若有啟用非母語練習模式，報告會額外包含 **`Non-Native Fluency & Expression Coaching`（非母語口說流暢度與表達專項覆盤）**，提供流暢度、詞彙精準度、文法清晰度評分與重點表達升級清單（支援 `1x` / `0.8x` 跟讀與一鍵收藏）。
- 在報告頁下方（或點擊頂部 **`完整對答與 AI 提示回顧`**）即可完整檢視當場**逐字問答對話、請求過的 AI 回答提示、題目翻譯與每輪即時救場／口說潤飾指引**，可篩選只看含提示／教練的輪次，並隨時點擊 `1x` / `0.8x` 重聽發音或收藏句子。
- 點擊 **`Export Markdown`（匯出 Markdown 報告）** 可下載包含完整逐字稿與各輪 AI 提示的 `.md` 復盤檔，所有紀錄均自動儲存在 **`History`（歷史）** 頁面。

### 6.2 使用高頻表達句庫（`Phrases` / `句庫`）
點擊頂部導覽列 **`Phrases (N)`（句庫）**：
- 彙整你在面試過程與報告中收藏的所有流暢表達與專業詞彙。
- 可隨時點擊 **`Listen 1x`（1x 朗讀）** 與 **`Shadow 0.8x`（0.8x 跟讀）** 反覆練習開口順暢度；熟練後可點擊 **`Remove`（移除）** 整理。

---

## 7. 常見問題排解（FAQ）

1. **點擊開始面試時跳出設定視窗或提示尚未設定模型？**
   - 請開啟 **`Configure Model`（設定雲端模型）**，填入有效 API Key 並點擊 **`Test Cloud Connection`** 確認出現 `Connected`。
2. **點擊麥克風提示瀏覽器不支援或無反應？**
   - `Web Speech API` 需使用桌面版 **Chrome** 或 **Edge**，並於網址列允許麥克風權限。若所處網路環境無法連線瀏覽器內建語音服務，可於設定切換為 **`Cloud Whisper STT`**，或直接使用鍵盤打字作答。
3. **開啟免持語音自動打斷（`Hands-free voice barge-in`）後經常誤觸打斷？**
   - 電腦喇叭外放音量較大時，麥克風容易收到 AI 自己的語音。請**配戴耳機**後再開啟自動打斷，或在未戴耳機時改用 **`Interrupt & Speak`** 按鈕或 `Esc` 鍵手動打斷。
4. **上傳 PDF 履歷提示無法擷取文字？**
   - 純掃描圖片型 PDF 不含文字層。建議直接複製履歷文字貼到左側履歷區，或轉存為 `.md` / `.txt` 後再上傳。
5. **在 Settings 填寫自訂 Base URL 顯示安全攔截錯誤？**
   - 出於開源安全規範，伺服器會阻擋 `http://`、`localhost`、區域網路／私有 IP 與本機模型位址，請填寫公開的 `https://` 雲端大模型端點。

---

## 8. GitHub 開源上傳前檢查清單

推送程式碼到 GitHub 前，可確認以下項目：
- **金鑰隔離**：切勿建立含真實金鑰的 `.env` 或 `.env.local` 並納入版控（[`.gitignore`](../.gitignore) 已預設忽略 `.env*`，僅保留空白範本 [`.env.example`](../.env.example)）。
- **自動化驗證**：推送前執行完整檢查確保 CI 通過：
  ```bash
  npm run typecheck
  npm run lint
  npm test
  npm run build
  ```
- **開源規範檔案**：專案已內建 MIT 授權 [`LICENSE`](../LICENSE)、安全政策 [`SECURITY.md`](../SECURITY.md)、貢獻指南 [`CONTRIBUTING.md`](../CONTRIBUTING.md) 與 GitHub Actions CI 工作流程 [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)。
