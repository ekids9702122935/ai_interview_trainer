import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INTERVIEW_LANGUAGE,
  DEFAULT_NATIVE_SUPPORT_LANGUAGE,
  DEFAULT_UI_LOCALE,
  getMessages,
  INTERVIEW_LANGUAGE_META,
  INTERVIEW_LANGUAGE_OPTIONS,
  normalizeInterviewLanguage,
  normalizeUiLocale,
  UI_LOCALE_OPTIONS,
} from '@/lib/i18n';
import { buildInterviewerSystemPrompt } from '@/lib/prompts/interview';
import { getSamplePresets } from '@/lib/sample-data';
import type { InterviewConfig, UiLocale } from '@/lib/types';

describe('i18n defaults and priority ordering', () => {
  it('defaults to English UI/interview and Traditional Chinese native support', () => {
    expect(DEFAULT_UI_LOCALE).toBe('en');
    expect(DEFAULT_INTERVIEW_LANGUAGE).toBe('en-US');
    expect(DEFAULT_NATIVE_SUPPORT_LANGUAGE).toBe('zh-TW');
    expect(normalizeUiLocale(undefined)).toBe('en');
    expect(normalizeUiLocale('unknown')).toBe('en');
    expect(normalizeInterviewLanguage(undefined)).toBe('en-US');
  });

  it('orders languages as English -> Traditional Chinese -> Simplified Chinese -> others', () => {
    expect(UI_LOCALE_OPTIONS.map((item) => item.id)).toEqual([
      'en',
      'zh-TW',
      'zh-CN',
      'ja',
    ]);
    expect(INTERVIEW_LANGUAGE_OPTIONS.slice(0, 4)).toEqual([
      'en-US',
      'zh-TW',
      'zh-CN',
      'ja-JP',
    ]);
  });

  it('migrates legacy bilingual value to bilingual-en-zh', () => {
    expect(normalizeInterviewLanguage('bilingual')).toBe('bilingual-en-zh');
    expect(normalizeInterviewLanguage('ja-JP')).toBe('ja-JP');
  });

  it('provides complete localized dictionaries for every configured UI locale', () => {
    const locales: UiLocale[] = UI_LOCALE_OPTIONS.map((item) => item.id);
    for (const locale of locales) {
      const msg = getMessages(locale);
      expect(msg.app.title).toBe('AI Interview Trainer');
      expect(msg.setup.startButton.trim().length).toBeGreaterThan(0);
      expect(msg.settings.save.trim().length).toBeGreaterThan(0);
      expect(msg.interview.send.trim().length).toBeGreaterThan(0);
      expect(msg.report.exportMarkdown.trim().length).toBeGreaterThan(0);
      expect(msg.phrasebook.heading.trim().length).toBeGreaterThan(0);
      expect(msg.setup.nonNative.enableLabel.trim().length).toBeGreaterThan(0);
      expect(msg.interview.interruptAndSpeak.trim().length).toBeGreaterThan(0);
      expect(msg.history.heading.trim().length).toBeGreaterThan(0);
      for (const lang of INTERVIEW_LANGUAGE_OPTIONS) {
        expect(msg.interviewLanguages[lang].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('defines BCP-47 tags and instructions for every interview language', () => {
    for (const lang of INTERVIEW_LANGUAGE_OPTIONS) {
      const meta = INTERVIEW_LANGUAGE_META[lang];
      expect(meta.bcp47.trim().length).toBeGreaterThan(0);
      expect(meta.promptInstruction.trim().length).toBeGreaterThan(0);
      expect(meta.openingTrigger.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('multilingual interview prompts and presets', () => {
  it('embeds target interview language instructions dynamically', () => {
    const base: InterviewConfig = {
      targetRole: 'Frontend Engineer',
      seniority: 'senior',
      interviewType: 'technical',
      style: 'rigorous',
      language: 'ja-JP',
      maxRounds: 6,
      resumeText: 'React & TypeScript experience',
      jobDescription: 'Build web products',
    };

    const jaPrompt = buildInterviewerSystemPrompt(base, 1);
    expect(jaPrompt).toContain('Japanese');
    expect(jaPrompt).toContain('switches the interview language mid-session');

    const enPrompt = buildInterviewerSystemPrompt({ ...base, language: 'en-US' }, 2);
    expect(enPrompt).toContain('professional English');
  });

  it('returns English presets by default and full Traditional Chinese presets for zh-TW', () => {
    const enPresets = getSamplePresets('en');
    expect(enPresets[0].config.language).toBe('en-US');
    expect(enPresets[0].config.targetRole).toBe('Senior Frontend Engineer');

    const twPresets = getSamplePresets('zh-TW');
    expect(twPresets[0].config.language).toBe('zh-TW');
    expect(twPresets[0].config.targetRole).toBe('資深前端工程師');
    expect(twPresets[0].config.resumeText).toContain('技術棧');
    expect(twPresets[0].config.resumeText).not.toContain('技术栈');
    expect(twPresets[0].config.jobDescription).toContain('工作職責');
  });
});
