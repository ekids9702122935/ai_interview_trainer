# AI Interview Trainer User & Configuration Guide

> Language: **English** | [繁體中文](./USER_GUIDE.zh-TW.md) | [简体中文](./USER_GUIDE.zh-CN.md) | [README (English)](../README.md) | [README (繁體中文)](../README.zh-TW.md)

This guide walks you through local setup, connecting online cloud LLMs and voice engines, customizing your resume and target role, using **anytime voice/streaming barge-in**, and practicing with **Non-Native Speaker Practice Mode**.

---

## Table of Contents

1. [Prerequisites & Local Startup](#1-prerequisites--local-startup)
2. [Step 1: Choose UI Language & Connect a Cloud LLM (Required)](#2-step-1-choose-ui-language--connect-a-cloud-llm-required)
3. [Step 2: Configure Voice Input, Speech & Anytime Barge-In](#3-step-2-configure-voice-input-speech--anytime-barge-in)
4. [Step 3: Configure Resume, Target Role & Non-Native Practice Mode](#4-step-3-configure-resume-target-role--non-native-practice-mode)
5. [Step 4: Live Interview Room Guide](#5-step-4-live-interview-room-guide)
6. [Step 5: Evaluation Reports, Markdown Export & Phrasebook Shadowing](#6-step-5-evaluation-reports-markdown-export--phrasebook-shadowing)
7. [Troubleshooting (FAQ)](#7-troubleshooting-faq)
8. [Pre-Push GitHub Checklist](#8-pre-push-github-checklist)

---

## 1. Prerequisites & Local Startup

- **Node.js**: `v20` or `v22` recommended.
- **Browser**: Desktop **Google Chrome** or **Microsoft Edge** recommended for built-in Web Speech API (`SpeechRecognition` + `speechSynthesis`) support. Other browsers work cleanly with typing or optional Cloud Whisper / Cloud TTS.

```bash
# 1. Install dependencies (first run)
npm install

# 2. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 2. Step 1: Choose UI Language & Connect a Cloud LLM (Required)

AI Interview Trainer connects strictly to **online HTTPS cloud LLMs** (no local models).

### 2.1 Switch Interface Language (Optional)
The globe selector in the top-right header defaults to **`English`**:
- Switch anytime between **`English`**, **`繁體中文`**, **`简体中文`**, and **`日本語`**.
- Changing the interface language is saved locally in `localStorage` and does **not** alter your chosen mock interview language.

### 2.2 Connect a Cloud LLM (Choose Option A or B)

#### Option A: Browser Settings (BYOK — Recommended)
1. Click **`Configure Model`** in the top-right header to open **`Model & Voice Settings`**.
2. On the **`Online Cloud LLMs`** tab, pick a provider:
   - **Google Gemini**: Default endpoint `https://generativelanguage.googleapis.com/v1beta`; recommended models `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-flash-latest` (supports both `AIza...` and `AQ....` keys).
   - **OpenAI**: Default endpoint `https://api.openai.com/v1`; models `gpt-4o-mini`, `gpt-4o`, `o3-mini`.
   - **Anthropic Claude**: Default endpoint `https://api.anthropic.com/v1`; models `claude-sonnet-4-20250514`, `claude-3-5-haiku-latest`.
   - **OpenAI-Compatible Cloud API**: Built-in presets for **DeepSeek**, **OpenRouter**, **Groq Cloud**, **Qwen (DashScope)**, **SiliconFlow**, **Moonshot Kimi**, **xAI Grok**, plus **`Custom HTTPS Cloud Endpoint`**.
3. Pick or type a **`Model ID`**.
4. Paste your **`API Key (BYOK)`**.
5. Click **`Test Cloud Connection`**. Once you see a green `Connected (...)` status, click **`Save Settings`**.

#### Option B: Server Environment Variables (`.env.local`)
1. Copy [`.env.example`](../.env.example) to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in the key(s) you want to provide on the server (e.g., `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENAI_COMPATIBLE_*`) and restart `npm run dev`.
3. Configured server providers display a **`.env set`** badge inside the Settings modal.

> **Security Notes**:
> - Browser BYOK keys remain in `localStorage` and are proxied transiently via same-origin `/api/*` routes solely to avoid browser CORS restrictions (Gemini keys are sent via `x-goog-api-key`, never query strings).
> - Server-side URL validation enforces public `https://` endpoints and blocks `http://`, `localhost`, and private/metadata IPs.

---

## 3. Step 2: Configure Voice Input, Speech & Anytime Barge-In

Open **`Configure Model`** → **`Voice Input & Speech`**:

- **Speech-to-Text Engine (STT)**:
  - **`Browser Web Speech API`** (default, free, live interim captions in Chrome/Edge; recognizes the single configured interview language).
  - **`Gemini Multimodal Auto-Detect`** (recommended for non-native speakers; reuses your Gemini API key with Web Audio RMS silence auto-stop to transcribe verbatim in **any spoken language**, including accidental Chinese or mixed EN+ZH during an English interview, and automatically logs & triggers the **Live Rescue & Guidance** coach).
  - **`Cloud Whisper STT`** (uploads recordings to an OpenAI-compatible `/audio/transcriptions` endpoint).
- **Text-to-Speech Engine (TTS)**:
  - **`Browser Neural/System Voices`** (default, free; ranks `Online (Natural)`, `Neural`, and `Google` voices highest automatically).
  - **`Gemini Neural Voice`** (human-like native neural speech via `gemini-2.5-flash-preview-tts` with speaker personas such as `Kore`, `Puck`, `Charon`, `Zephyr`, `Aoede`, `Fenrir`; features PCM silence trimming, paragraph coalescing, and look-ahead `<audio>` preloading to minimize inter-sentence gaps).
  - **`Cloud Neural TTS`** (OpenAI-compatible `/audio/speech` endpoint).
- **Voice Controls**:
  - **`Auto-speak interviewer questions`**: Automatically streams and reads each interviewer sentence as it generates.
  - **`Auto-send after silence`**: Submits your spoken answer automatically after your chosen silence delay (`1.5s`, `2.5s`, or `3.5s`).
  - **`Hands-free continuous call mode`**: Keeps a full two-way voice loop running automatically (`AI speaks -> mic opens -> silence pause submits -> AI replies`), ideal for real-time phone-screen simulation.
  - **`Hands-free voice barge-in`**: Automatically stops AI playback and starts listening as soon as you begin speaking (**use headphones** to prevent speaker audio from triggering self-interruption).
  - **`Speech Rate`**: Adjustable between `0.75x` and `1.50x`, and can be changed **live mid-playback** using the `-` / `+` controls in the Interview Room toolbar without restarting playback.

Click **`Save Settings`** when finished.

---

## 4. Step 3: Configure Resume, Target Role & Non-Native Practice Mode

On the **`Setup`** screen:

1. **Quick Sample or Personal Resume**:
   - Click **`Quick sample`** (`Frontend`, `Backend`, or `AI PM`) to try the app immediately, or upload a **`.pdf` / `.md` / `.txt`** resume (up to 5 MB; pure-JS `unpdf` extraction) or paste text directly.
2. **Target Role, HR / Stage Type & Multi-Stage Hiring Loop**:
   - Fill in **`Target Role *`**, optional **`Target Company / Team`**, **`Seniority Level`**, **`Interview Language`**, and **`Job Description (JD)`**.
   - Choose **`Single Stage`** (select from **`HR Screening & Culture / Salary Q&A`**, `Technical`, `System Design`, `Behavioral`, **`Hiring Manager`**, `Product`, **`Executive / Bar-Raiser`**, or `General`) OR switch to **`Multi-Stage Loop`** and pick a template (`Standard 3-Stage: HR -> Tech -> Manager`, `Full Onsite 4-Stage`, `HR + Tech`, `HR + Behavioral`) or customize your own stages.
   - Inside the Interview Room, a Stage Stepper bar shows your progress and lets you click **`Next Stage`** seamlessly once a stage's rounds wrap up (each stage switches interviewer persona and neural voice automatically).
3. **Recommended Setup for Non-Native Practice** (e.g., practicing an English interview as a Traditional Chinese speaker):
   - Set **`Interview Language`** to **`English`**.
   - Under **`Non-Native Speaker Practice Mode`**, check **`Enable Non-Native Coaching`**.
   - Set **`Your Native / Support Language`** to **`繁體中文 (Traditional)`** (or your preferred support language).
   - Keep **`Auto-coach phrasing after each reply`** checked.
4. Click **`Start Mock Interview`**.

---

## 5. Step 4: Live Interview Room Guide

### 5.0 Video-Call Interview Studio & Live Presence
- **Animated Stage Personas**: Each interview stage displays a live video-call viewport featuring a distinct animated interviewer persona (`Elena Vance` for HR, `Maya Chen` for Technical, `Marcus Reid` for System Design, `David Park` for Hiring Manager, `Victoria Grant` for Executive, etc.) with breathing, blinking, attentive listening nods, thinking cues, and rate-synced speaking animations.
- **Stage Join Transitions & Call SFX**: Entering the room or clicking **`Next Stage`** triggers a realistic room-joining transition and a soft synthesized call chime (toggleable via **`SFX On/Off`**).
- **Live Closed Captions (`CC On/Off`) & Self-View Camera (`Camera On/Off`)**: Toggle live subtitle captions below the video feed, and optionally enable your own mirrored webcam Picture-in-Picture (strictly opt-in; never forced).
- **Answer Pacing Timer**: Tracks your live spoken/typed response time with color-coded pacing (`Great pace <90s`, `Start wrapping up` at 90–150s, `Getting long` >150s) alongside stage-specific presence tips. Click **`Hide Video`** in the toolbar anytime to collapse back to a transcript-only view.

### 5.1 Anytime Barge-In (Interrupting the AI)
Whenever the interviewer is speaking or streaming text, you can interrupt immediately in 4 ways:
- Click the red **`Interrupt & Speak`** button on the status strip.
- Click the **microphone button** next to the composer.
- Press **`Esc`** on your keyboard to stop AI speech and abort streaming (partial text is kept with `[interrupted]`).
- Type and press **`Enter`** to abort current AI output and send your response immediately.
- Optionally toggle **`Voice Barge-In On`** in the toolbar (with headphones) for hands-free voice interruption.

### 5.2 Hybrid Voice + Text Input & Live Language Switching
- Speak into your mic to watch live interim transcripts append to the composer, fix any domain terms with your keyboard if needed, and press **`Enter`** to send (`Shift + Enter` for newline).
- Switch **`Interview language`** or cycle **`Speed: 0.8x / 0.95x / 1.1x`** directly from the Interview Room toolbar at any time without restarting the session.

### 5.3 Non-Native Coaching Tools (`Coach On`)
- **Per-Turn Expression Coach**: Runs asynchronously after each answer and displays a **`Fluency X/100`** badge, a **`More Natural Version`** rewrite (with **`1x`**, **`0.8x`** slow shadowing, and **`Save`**), and **`Word & Phrase Upgrades`**.
- **`How to Say...` Express Helper**: Enter an idea in your native language or rough phrasing to get 3 interview-ready spoken options + key vocabulary, with **`1x` / `0.8x`** audio, **`Insert`**, and **`Save`**.
- **On-Demand `Translate`**: Translate any interviewer message into your support language with key domain terms explained, or replay it slowly at **`0.8x`**.
- **`Answer Hint`**: Get 2–3 concise answering angles plus starter phrases without spoiling a full script.

---

## 6. Step 5: Evaluation Reports, Markdown Export & Phrasebook Shadowing

- Click **`End & Evaluate`** to generate an overall score (`0–100`), hire recommendation, 5-dimension assessment, strengths/improvements, per-question reviews, and (when enabled) **`Non-Native Fluency & Expression Coaching`**.
- Scroll to **`Full Interview Transcript & AI Coaching Replay`** inside the report (or click **`Full Q&A & AI Coaching Replay`** at the top) to review all verbatim Q&A turns, saved AI Answer Hints, question translations, off-target language flags, and per-turn coaching feedback (`1x` / `0.8x` shadowing audio & `Save` to Phrasebook), with a **`Coach & Hints Only`** filter.
- Click **`Export Markdown`** to download the complete report plus annotated transcript & coaching archive, or reopen any past session anytime in **`History`**.
- Open **`Phrases (N)`** in the header to practice all saved expressions using **`Listen 1x`** and **`Shadow 0.8x`**.

---

## 7. Troubleshooting (FAQ)

1. **"No cloud LLM API key detected" or `Configure Model` opens on Start**: Enter a valid API key in **`Configure Model`** and verify with **`Test Cloud Connection`**.
2. **Microphone unsupported or network error in Web Speech**: Use desktop **Chrome** or **Edge** with mic permission enabled, or switch STT to **`Cloud Whisper STT`** (or type directly).
3. **Hands-free voice barge-in triggers on AI playback**: Wear headphones when **`Hands-free voice barge-in`** is enabled, or disable it and use **`Interrupt & Speak`** / **`Esc`**.
4. **PDF resume extracts empty text**: Scanned image PDFs have no text layer—paste the text directly or upload `.md`/`.txt`.
5. **Custom Base URL rejected**: Only public `https://` cloud endpoints are permitted (`http://`, `localhost`, and private networks are blocked by design).

---

## 8. Pre-Push GitHub Checklist

- Never commit `.env` or `.env.local` with real API keys ([`.gitignore`](../.gitignore) excludes `.env*`).
- Run all verification checks before pushing:
  ```bash
  npm run typecheck
  npm run lint
  npm test
  npm run build
  ```
- Includes MIT [`LICENSE`](../LICENSE), [`SECURITY.md`](../SECURITY.md), [`CONTRIBUTING.md`](../CONTRIBUTING.md), and GitHub Actions CI [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
