import { STAGE_DEFAULT_VOICES } from '@/lib/interview/stages';
import type { InterviewType } from '@/lib/types';

export type InterviewerAvatarState =
  | 'joining'
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'synthesizing'
  | 'speaking';

export type AnswerPacingLevel = 'idle' | 'concise' | 'wrap-up' | 'long';

export type PersonaHairStyle =
  | 'long-wave'
  | 'bob'
  | 'short-neat'
  | 'side-part'
  | 'textured'
  | 'silver-bob';

export interface InterviewerPersona {
  type: InterviewType;
  name: string;
  initials: string;
  voiceName: string;
  backdropFrom: string;
  backdropTo: string;
  accentColor: string;
  glowColor: string;
  skinTone: string;
  hairColor: string;
  hairStyle: PersonaHairStyle;
  outfitColor: string;
  shirtColor: string;
  hasGlasses: boolean;
  hasNecklace?: boolean;
  hasStubble?: boolean;
}

export const INTERVIEWER_PERSONAS: Record<InterviewType, InterviewerPersona> = {
  hr: {
    type: 'hr',
    name: 'Elena Vance',
    initials: 'EV',
    voiceName: STAGE_DEFAULT_VOICES.hr,
    backdropFrom: '#1e1b4b',
    backdropTo: '#312e81',
    accentColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.35)',
    skinTone: '#f2c6a6',
    hairColor: '#4b2c20',
    hairStyle: 'long-wave',
    outfitColor: '#1e293b',
    shirtColor: '#f8fafc',
    hasGlasses: false,
    hasNecklace: true,
  },
  technical: {
    type: 'technical',
    name: 'Maya Chen',
    initials: 'MC',
    voiceName: STAGE_DEFAULT_VOICES.technical,
    backdropFrom: '#0f172a',
    backdropTo: '#1e293b',
    accentColor: '#818cf8',
    glowColor: 'rgba(129, 140, 248, 0.38)',
    skinTone: '#f5cfa8',
    hairColor: '#1f2937',
    hairStyle: 'bob',
    outfitColor: '#312e81',
    shirtColor: '#e2e8f0',
    hasGlasses: true,
  },
  'system-design': {
    type: 'system-design',
    name: 'Marcus Reid',
    initials: 'MR',
    voiceName: STAGE_DEFAULT_VOICES['system-design'],
    backdropFrom: '#09152b',
    backdropTo: '#162a4a',
    accentColor: '#34d399',
    glowColor: 'rgba(52, 211, 153, 0.35)',
    skinTone: '#c68b65',
    hairColor: '#18181b',
    hairStyle: 'short-neat',
    outfitColor: '#1e293b',
    shirtColor: '#cbd5e1',
    hasGlasses: true,
    hasStubble: true,
  },
  behavioral: {
    type: 'behavioral',
    name: 'Claire Brooks',
    initials: 'CB',
    voiceName: STAGE_DEFAULT_VOICES.behavioral,
    backdropFrom: '#1a1836',
    backdropTo: '#2c2552',
    accentColor: '#a78bfa',
    glowColor: 'rgba(167, 139, 250, 0.36)',
    skinTone: '#eec2a0',
    hairColor: '#7c4728',
    hairStyle: 'long-wave',
    outfitColor: '#334155',
    shirtColor: '#f1f5f9',
    hasGlasses: false,
    hasNecklace: true,
  },
  'hiring-manager': {
    type: 'hiring-manager',
    name: 'David Park',
    initials: 'DP',
    voiceName: STAGE_DEFAULT_VOICES['hiring-manager'],
    backdropFrom: '#111827',
    backdropTo: '#1f2937',
    accentColor: '#60a5fa',
    glowColor: 'rgba(96, 165, 250, 0.36)',
    skinTone: '#efc39b',
    hairColor: '#1c1917',
    hairStyle: 'side-part',
    outfitColor: '#172554',
    shirtColor: '#f8fafc',
    hasGlasses: false,
  },
  product: {
    type: 'product',
    name: 'Liam Foster',
    initials: 'LF',
    voiceName: STAGE_DEFAULT_VOICES.product,
    backdropFrom: '#14213d',
    backdropTo: '#1e3a5f',
    accentColor: '#fbbf24',
    glowColor: 'rgba(251, 191, 36, 0.32)',
    skinTone: '#eab996',
    hairColor: '#5b3a29',
    hairStyle: 'textured',
    outfitColor: '#374151',
    shirtColor: '#ffffff',
    hasGlasses: true,
  },
  executive: {
    type: 'executive',
    name: 'Victoria Grant',
    initials: 'VG',
    voiceName: STAGE_DEFAULT_VOICES.executive,
    backdropFrom: '#18181b',
    backdropTo: '#27272a',
    accentColor: '#f472b6',
    glowColor: 'rgba(244, 114, 182, 0.32)',
    skinTone: '#e8baa0',
    hairColor: '#6b7280',
    hairStyle: 'silver-bob',
    outfitColor: '#0f172a',
    shirtColor: '#f8fafc',
    hasGlasses: false,
    hasNecklace: true,
  },
  general: {
    type: 'general',
    name: 'Alex Morgan',
    initials: 'AM',
    voiceName: STAGE_DEFAULT_VOICES.general,
    backdropFrom: '#0f172a',
    backdropTo: '#1e1b4b',
    accentColor: '#6366f1',
    glowColor: 'rgba(99, 102, 241, 0.38)',
    skinTone: '#e3b28e',
    hairColor: '#27272a',
    hairStyle: 'side-part',
    outfitColor: '#1e293b',
    shirtColor: '#f1f5f9',
    hasGlasses: false,
  },
};

export function getInterviewerPersona(type: InterviewType): InterviewerPersona {
  return INTERVIEWER_PERSONAS[type] ?? INTERVIEWER_PERSONAS.general;
}

export function getAnswerPacingLevel(seconds: number): AnswerPacingLevel {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'idle';
  if (seconds <= 90) return 'concise';
  if (seconds <= 150) return 'wrap-up';
  return 'long';
}

export function extractLatestCaptionExcerpt(text: string, maxChars = 150): string {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (cleaned.length <= maxChars) return cleaned;

  const sentences = cleaned
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length > 1) {
    const last = sentences[sentences.length - 1];
    const prev = sentences[sentences.length - 2];
    const combined = `${prev} ${last}`.trim();
    if (combined.length <= maxChars + 12) {
      return `… ${combined}`;
    }
    if (last.length <= maxChars) {
      return `… ${last}`;
    }
  }

  return `…${cleaned.slice(-Math.max(24, maxChars - 1)).trimStart()}`;
}
