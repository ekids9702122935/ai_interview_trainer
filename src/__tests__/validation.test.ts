import { describe, expect, it } from 'vitest';
import { validateRemoteHttpsUrl } from '@/lib/llm/validation';

describe('validateRemoteHttpsUrl', () => {
  it('accepts public HTTPS cloud LLM endpoints and strips trailing slashes', () => {
    const cases = [
      ['https://api.openai.com/v1/', 'https://api.openai.com/v1'],
      [
        'https://generativelanguage.googleapis.com/v1beta',
        'https://generativelanguage.googleapis.com/v1beta',
      ],
      ['https://api.deepseek.com/v1///', 'https://api.deepseek.com/v1'],
      ['https://openrouter.ai/api/v1', 'https://openrouter.ai/api/v1'],
      ['https://api.anthropic.com/v1', 'https://api.anthropic.com/v1'],
    ];

    for (const [input, expected] of cases) {
      const res = validateRemoteHttpsUrl(input);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.url).toBe(expected);
      }
    }
  });

  it('rejects HTTP, local hostnames, private networks, and metadata IPs', () => {
    const blocked = [
      '',
      'http://api.openai.com/v1',
      'https://localhost:11434/v1',
      'https://127.0.0.1:8080/v1',
      'https://0.0.0.0/v1',
      'https://10.0.0.1/v1',
      'https://192.168.1.50/v1',
      'https://172.16.5.4/v1',
      'https://172.31.255.1/v1',
      'https://169.254.169.254/latest',
      'https://100.64.0.1/v1',
      'https://[::1]:11434/v1',
      'https://ollama.local/v1',
      'https://model.internal/v1',
      'https://user:pass@api.openai.com/v1',
      'https://api.openai.com/v1?key=secret',
    ];

    for (const url of blocked) {
      const res = validateRemoteHttpsUrl(url);
      expect(res.ok).toBe(false);
    }
  });
});
