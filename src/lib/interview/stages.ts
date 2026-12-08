import type {
  InterviewConfig,
  InterviewStageConfig,
  InterviewType,
} from '@/lib/types';

export const INTERVIEW_TYPE_ORDER: readonly InterviewType[] = [
  'hr',
  'technical',
  'system-design',
  'behavioral',
  'hiring-manager',
  'product',
  'executive',
  'general',
] as const;

export const STAGE_DEFAULT_VOICES: Record<InterviewType, string> = {
  hr: 'Zephyr',
  technical: 'Kore',
  'system-design': 'Fenrir',
  behavioral: 'Aoede',
  'hiring-manager': 'Charon',
  product: 'Puck',
  executive: 'Charon',
  general: 'Kore',
};

export type MultiStagePresetId =
  | 'standard-3'
  | 'full-onsite-4'
  | 'hr-tech-2'
  | 'hr-behavioral-2';

export interface MultiStagePresetDefinition {
  id: MultiStagePresetId;
  stages: Array<Omit<InterviewStageConfig, 'id'>>;
}

export const MULTI_STAGE_PRESETS: readonly MultiStagePresetDefinition[] = [
  {
    id: 'standard-3',
    stages: [
      { type: 'hr', rounds: 3, style: 'friendly', voiceName: STAGE_DEFAULT_VOICES.hr },
      { type: 'technical', rounds: 4, style: 'rigorous', voiceName: STAGE_DEFAULT_VOICES.technical },
      {
        type: 'hiring-manager',
        rounds: 3,
        style: 'rigorous',
        voiceName: STAGE_DEFAULT_VOICES['hiring-manager'],
      },
    ],
  },
  {
    id: 'full-onsite-4',
    stages: [
      { type: 'hr', rounds: 3, style: 'friendly', voiceName: STAGE_DEFAULT_VOICES.hr },
      { type: 'technical', rounds: 4, style: 'rigorous', voiceName: STAGE_DEFAULT_VOICES.technical },
      {
        type: 'system-design',
        rounds: 3,
        style: 'challenging',
        voiceName: STAGE_DEFAULT_VOICES['system-design'],
      },
      {
        type: 'executive',
        rounds: 2,
        style: 'friendly',
        voiceName: STAGE_DEFAULT_VOICES.executive,
      },
    ],
  },
  {
    id: 'hr-tech-2',
    stages: [
      { type: 'hr', rounds: 3, style: 'friendly', voiceName: STAGE_DEFAULT_VOICES.hr },
      { type: 'technical', rounds: 5, style: 'rigorous', voiceName: STAGE_DEFAULT_VOICES.technical },
    ],
  },
  {
    id: 'hr-behavioral-2',
    stages: [
      { type: 'hr', rounds: 3, style: 'friendly', voiceName: STAGE_DEFAULT_VOICES.hr },
      { type: 'behavioral', rounds: 4, style: 'friendly', voiceName: STAGE_DEFAULT_VOICES.behavioral },
    ],
  },
] as const;

export function createCustomStage(
  type: InterviewType = 'hr',
  indexHint = 0
): InterviewStageConfig {
  return {
    id: `stage-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${indexHint}`,
    type,
    rounds: type === 'hr' || type === 'executive' ? 3 : 4,
    style: type === 'hr' || type === 'behavioral' ? 'friendly' : 'rigorous',
    voiceName: STAGE_DEFAULT_VOICES[type],
  };
}

export function clonePresetStages(presetId: MultiStagePresetId): InterviewStageConfig[] {
  const preset =
    MULTI_STAGE_PRESETS.find((item) => item.id === presetId) ?? MULTI_STAGE_PRESETS[0];
  return preset.stages.map((stage, idx) => ({
    ...stage,
    id: `stage-${preset.id}-${idx + 1}`,
  }));
}

export function getEffectiveStages(config: InterviewConfig): InterviewStageConfig[] {
  if (config.multiStageEnabled && config.stages && config.stages.length > 0) {
    return config.stages.map((stage, idx) => ({
      id: stage.id || `stage-${idx + 1}`,
      type: stage.type,
      title: stage.title,
      rounds: Math.max(1, Math.min(12, Math.round(stage.rounds || 3))),
      style: stage.style || 'rigorous',
      voiceName: stage.voiceName || STAGE_DEFAULT_VOICES[stage.type],
    }));
  }

  return [
    {
      id: 'stage-single',
      type: config.interviewType,
      rounds: Math.max(1, Math.min(20, Math.round(config.maxRounds || 6))),
      style: config.style,
      voiceName: STAGE_DEFAULT_VOICES[config.interviewType],
    },
  ];
}
