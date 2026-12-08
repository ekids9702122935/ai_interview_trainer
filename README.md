# AI Interview Trainer

An open-source AI mock interviewer web application supporting **resume & job-description customization**, **text + voice interaction**, **multilingual UI and interview language switching**, and **multiple cloud LLM providers** (MIT Licensed).

> 🌐 **Documentation Languages**: **English** | [繁體中文](./README.zh-TW.md)
> 📘 **User Guides / 使用指南**: [English](./docs/USER_GUIDE.md) | [繁體中文](./docs/USER_GUIDE.zh-TW.md) | [简体中文](./docs/USER_GUIDE.zh-CN.md)

---

## Features

- **Resume & JD Tailoring + Multi-Stage Hiring Loops (with HR & Panel Q&A)**: Upload `.pdf`, `.md`, or `.txt` resumes (pure-JS PDF parsing via `unpdf`, no native binaries) or paste text directly. Practice **Single Stage** (`HR Screening`, `Technical`, `System Design`, `Behavioral`, `Hiring Manager`, `Product`, `Executive`, `General`) or chain realistic **Multi-Stage Loops** (e.g. `HR -> Technical -> Hiring Manager -> Executive`) with seamless stage handovers, distinct neural interviewer voices per round, and stage-by-stage evaluation breakdowns.
- **Video-Call Interview Studio & Animated Stage Personas**: Practices inside a realistic split-screen video-call room featuring distinct animated SVG interviewer avatars (reacting live with eye blinks, attentive nods, thinking gaze, speaking halo, and rate-synced lip-sync), stage handover joining transitions, **Live Closed Captions (`CC`)**, optional mirrored **Candidate Self-View Webcam (`Camera On/Off`)** Picture-in-Picture, **Answer Pacing Timer** (`<90s` / wrap-up / long indicators + stage presence tips), and gentle synthesized **Call SFX** (with a one-click **`Hide Video`** toggle).
- **English-Default UI with Live Language Switching**: Ships in **English** by default with an instant header switcher for **English**, **繁體中文**, **简体中文**, and **日本語**.
- **Selectable & Live-Switchable Interview Language**: Conduct interviews in **English**, **繁體中文**, **简体中文**, **日本語**, **한국어**, **Español**, **Français**, **Deutsch**, or **Bilingual (EN + ZH)** — configurable both during setup and **mid-interview** from the Interview Room toolbar.
- **Natural Human-Like Voice, Live Speed Control & Hands-Free Call Mode**:
  - **Smart Browser Neural Voices + Sentence Streaming**: Automatically ranks Edge/Chrome `Online (Natural)` / `Neural` / `Google` voices first and starts speaking sentence 1 immediately while tokens continue streaming.
  - **Gemini Native Neural Voice & Seamless Audio**: Switch TTS to **Gemini Neural Voice** (`gemini-2.5-flash-preview-tts`, voices like `Kore`, `Puck`, `Aoede`) with PCM dead-silence trimming, 2-stage paragraph coalescing, and `<audio>` element preloading so sentences flow smoothly without awkward pauses.
  - **Gemini Multimodal Auto-Detect STT & Live Rescue Coaching**: Enable **Gemini Multimodal Auto-Detect** STT to automatically recognize any spoken language—even accidental native-language speech (e.g. Chinese during an English interview) or code-switching—record it immediately, have the interviewer handle it realistically in character, and display a **Live Rescue & Guidance** card with question clarification, ready-to-say recovery phrases, and step-by-step guidance.
  - **Live Mid-Playback Speed Control**: Adjust playback speed (`0.75x`–`1.50x`) in real time with the `-` / `+` toolbar buttons without restarting audio.
  - **Hands-Free Continuous Call Mode & Barge-In**: Enable **Hands-Free Call** with configurable silence delay (`1.5s` / `2.5s` / `3.5s`) so the mic opens automatically after AI turns, submits when you pause, and supports interrupting mid-turn via **Interrupt & Speak**, `Esc`, or VAD barge-in (headphones recommended).
  - Optional **Cloud TTS / Whisper STT** via OpenAI-compatible `/audio/speech` and `/audio/transcriptions` endpoints.
- **Non-Native Speaker Practice & Coaching Mode**:
  - Per-turn fluency scoring, natural phrasing rewrites, and word/phrase upgrades explained in your native language (`/api/interview/language-coach`).
  - Live **"How to Say..." Express Helper** to turn native-language ideas into 3 interview-ready spoken options (`/api/interview/express-helper`).
  - On-demand question translation with key domain terms (`/api/interview/translate`), quick `0.8x` slow shadowing audio playback, post-interview fluency reporting, and a persistent **Phrasebook**.
- **Online Cloud LLMs Only (No Local Models)**:
  - **Google Gemini** (`gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-flash-latest`)
  - **OpenAI** (`gpt-4o-mini`, `gpt-4o`, `o3-mini`)
  - **Anthropic Claude** (`claude-sonnet-4-20250514`, `claude-3-5-haiku-latest`)
  - **OpenAI-Compatible Cloud Endpoints**: Built-in presets for DeepSeek, OpenRouter, Groq, Qwen (DashScope), SiliconFlow, Moonshot Kimi, xAI Grok, and custom public `https://` endpoints.
- **Structured Evaluation, Full Q&A Coaching Replay & Local History**: Generates a 0–100 score, hire recommendation, 5-dimension skill breakdown, strengths/improvements, per-question reviews, a complete **Full Transcript & AI Coaching Replay** archive (preserving verbatim Q&A, AI Answer Hints, translations, and every turn's coaching notes with 1x/0.8x audio playback), and one-click Markdown export.
- **Open-Source Security**: MIT license, server-side SSRF validation enforcing public `https://` cloud URLs only, BYOK keys kept in browser `localStorage`, and no secrets committed to git.

---

## Supported Online Cloud LLMs

| Provider | Protocol | Default Base URL | Example Models |
| --- | --- | --- | --- |
| Google Gemini | Gemini REST + SSE | `https://generativelanguage.googleapis.com/v1beta` | `gemini-3.5-flash-lite`, `gemini-3.5-flash` |
| OpenAI | Chat Completions + SSE | `https://api.openai.com/v1` | `gpt-4o-mini`, `gpt-4o`, `o3-mini` |
| Anthropic | Messages API + SSE | `https://api.anthropic.com/v1` | `claude-sonnet-4-20250514`, `claude-3-5-haiku-latest` |
| OpenAI-Compatible | Chat Completions + SSE | DeepSeek / OpenRouter / Groq / Qwen / SiliconFlow / Custom HTTPS | `deepseek-chat`, `qwen-plus`, etc. |

---

## Quick Start

### 1. Clone and install dependencies

```bash
git clone https://github.com/ekids9702122935/ai_interview_trainer.git
cd ai_interview_trainer
npm install
```

### 2. Configure API credentials (choose one)

- **Option A — Browser BYOK (Recommended)**: Launch the app and click **Configure Model** in the top-right header to enter your API key in browser `localStorage`.
- **Option B — Server Environment Variables**: Copy `.env.example` to `.env.local` and fill in your cloud keys:

```bash
cp .env.example .env.local
```

> Never commit `.env.local` to Git.

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in desktop **Chrome** or **Edge** for built-in Web Speech API support. For a complete walkthrough of model setup, voice barge-in, and Non-Native Practice Mode, read the [User Guide (English)](./docs/USER_GUIDE.md), [繁體中文指南](./docs/USER_GUIDE.zh-TW.md), or [简体中文指南](./docs/USER_GUIDE.zh-CN.md).

---

## Scripts

```bash
npm run dev        # Start Next.js development server
npm run typecheck  # Run TypeScript compiler check
npm run lint       # Run ESLint checks
npm test           # Run Vitest unit tests
npm run build      # Build production bundle
```

---

## Architecture

- **Frontend**: Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + Lucide Icons
- **i18n**: Typed dictionary system in `src/lib/i18n/` (defaulting to `en`, extensible to any locale)
- **Voice**: Web Speech API (`SpeechRecognition` + `speechSynthesis`) + optional `/api/voice/tts` and `/api/voice/stt` proxies
- **Backend Route Handlers**: Next.js API routes eliminate browser CORS issues and validate public HTTPS cloud endpoints
- **PDF Resume Parser**: `unpdf` (pure JS, zero native binary dependencies)

---

## License

[MIT](./LICENSE)
