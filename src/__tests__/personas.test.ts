import { describe, expect, it } from 'vitest';
import {
  INTERVIEWER_PERSONAS,
  extractLatestCaptionExcerpt,
  getAnswerPacingLevel,
  getInterviewerPersona,
} from '@/lib/interview/personas';
import {
  INTERVIEW_TYPE_ORDER,
  STAGE_DEFAULT_VOICES,
} from '@/lib/interview/stages';

describe('interviewer personas & immersion helpers', () => {
  it('provides a distinct, fully populated persona for every interview stage type', () => {
    const seenNames = new Set<string>();

    for (const type of INTERVIEW_TYPE_ORDER) {
      const persona = INTERVIEWER_PERSONAS[type];
      expect(persona).toBeDefined();
      expect(persona.type).toBe(type);
      expect(persona.name.length).toBeGreaterThan(2);
      expect(persona.voiceName).toBe(STAGE_DEFAULT_VOICES[type]);
      expect(persona.backdropFrom).toMatch(/^#[0-9a-f]{6}$/i);
      expect(persona.backdropTo).toMatch(/^#[0-9a-f]{6}$/i);
      seenNames.add(persona.name);
    }

    expect(seenNames.size).toBe(INTERVIEW_TYPE_ORDER.length);
  });

  it('returns the expected persona lookup via getInterviewerPersona', () => {
    expect(getInterviewerPersona('hr').name).toBe('Elena Vance');
    expect(getInterviewerPersona('technical').hasGlasses).toBe(true);
    expect(getInterviewerPersona('executive').hairStyle).toBe('silver-bob');
  });

  it('classifies answer pacing across concise, wrap-up, and long boundaries', () => {
    expect(getAnswerPacingLevel(0)).toBe('idle');
    expect(getAnswerPacingLevel(-5)).toBe('idle');
    expect(getAnswerPacingLevel(1)).toBe('concise');
    expect(getAnswerPacingLevel(90)).toBe('concise');
    expect(getAnswerPacingLevel(91)).toBe('wrap-up');
    expect(getAnswerPacingLevel(150)).toBe('wrap-up');
    expect(getAnswerPacingLevel(151)).toBe('long');
  });

  it('formats and truncates live closed-caption excerpts cleanly', () => {
    expect(extractLatestCaptionExcerpt('  **Hi Alan**, welcome!  ')).toBe(
      'Hi Alan, welcome!'
    );

    const longResponse =
      'Thanks for joining us today on this engineering call. I looked through your firmware work with Zephyr RTOS and low-power BLE sensors. Could you walk me through one challenging architecture trade-off you handled recently?';
    const excerpt = extractLatestCaptionExcerpt(longResponse, 110);
    expect(excerpt.startsWith('…')).toBe(true);
    expect(excerpt).toContain('Could you walk me through');
    expect(excerpt.length).toBeLessThanOrEqual(125);
  });
});
