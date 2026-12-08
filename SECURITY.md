# Security Policy

## API Key Handling

AI Interview Trainer supports two ways of providing online LLM credentials:

1. **Browser BYOK (Bring Your Own Key)**:
   - Keys entered in the UI Settings modal are persisted only in your browser's `localStorage`.
   - Requests are sent over your app origin to Next.js API Route Handlers (`/api/*`) solely to avoid third-party browser CORS restrictions and are forwarded transiently over HTTPS to your chosen LLM provider.
   - API keys are never persisted on the server, never written to logs, and never appended to URL query strings (for example, Gemini keys are sent via the `x-goog-api-key` header).
2. **Server Environment Variables (`.env.local`)**:
   - Self-hosters may configure keys in `.env.local`, which is excluded from git via `.gitignore`.
   - `/api/providers` exposes only boolean availability flags (`true` / `false`), never raw secret values.

## SSRF & Network Protections

This project is strictly designed for **online HTTPS cloud LLMs** and enforces server-side URL validation (`validateRemoteHttpsUrl`) on all custom `baseUrl` parameters:

- Only `https://` URLs are accepted.
- URLs containing embedded credentials (`user:pass@host`) are rejected.
- Loopback, link-local, RFC 1918 private subnets, CGNAT, `.local` / `.internal` hostnames, and IPv6 loopback/ULA ranges are blocked.

## Reporting a Vulnerability

If you discover a security issue, please avoid disclosing secrets or exploits in public issues. Open a minimal private security advisory on GitHub or report via the repository's security contact.
