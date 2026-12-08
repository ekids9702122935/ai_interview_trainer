# Contributing to AI Interview Trainer

Thank you for contributing to **AI Interview Trainer**!

## Development Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge (recommended for built-in Web Speech API voice features).

## Quality Checks

Before opening a pull request, please ensure all checks pass:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Adding a New Online LLM Provider Preset

1. Add online HTTPS presets to `src/lib/llm/presets.ts` (for OpenAI-compatible services, add an entry to `OPENAI_COMPATIBLE_PRESETS`).
2. Only add **public HTTPS cloud endpoints** (`https://...`). Do not add `http://`, `localhost`, or private-network endpoints.
3. If introducing a non-OpenAI protocol family, implement SSE delta parsing in `src/lib/llm/sse-parser.ts`, wire it into `src/lib/llm/client.ts`, and add unit tests under `src/__tests__/`.

## Commit & PR Guidelines

- Never commit `.env.local` or real API keys.
- Keep dependencies permissively licensed (`MIT`, `Apache-2.0`, `ISC`, `BSD`).
- Add or update Vitest unit tests for any logic under `src/lib/`.
