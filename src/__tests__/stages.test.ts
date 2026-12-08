import { describe, expect, it } from 'vitest';
import {
  MULTI_STAGE_PRESETS,
  STAGE_DEFAULT_VOICES,
  clonePresetStages,
  createCustomStage,
  getEffectiveStages,
} from '@/lib/interview/stages';
import { exportReportToMarkdown } from '@/lib/markdown-export';
import {
  buildEvaluationPrompt,
  buildHintPrompt,
  buildInterviewerSystemPrompt,
  parseEvaluationResponse,
} from '@/lib/prompts/interview';
import type { InterviewConfig, InterviewHistoryItem } from '@/lib/types';

const MULTI_STAGE_CONFIG: InterviewConfig = {
  targetRole: 'Senior Embedded Firmware Engineer',
  company: 'AeroSense',
  seniority: 'senior',
  interviewType: 'technical',
  style: 'rigorous',
  language: 'en-US',
  maxRounds: 6,
  multiStageEnabled: true,
  stages: clonePresetStages('standard-3'),
  resumeText: 'Led Zephyr RTOS BLE firmware development and production bring-up.',
  jobDescription: 'Design reliable low-power BLE products and collaborate cross-functionally.',
};

describe('multi-stage presets and stage helpers', () => {
  it('provides presets starting with dedicated HR screening and diverse stage types', () => {
    expect(MULTI_STAGE_PRESETS.length).toBeGreaterThanOrEqual(4);
    const standard = clonePresetStages('standard-3');
    expect(standard.map((s) => s.type)).toEqual(['hr', 'technical', 'hiring-manager']);
    expect(STAGE_DEFAULT_VOICES.hr).not.toBe(STAGE_DEFAULT_VOICES.technical);

    const customExec = createCustomStage('executive', 2);
    expect(customExec.type).toBe('executive');
    expect(customExec.voiceName).toBe(STAGE_DEFAULT_VOICES.executive);
  });

  it('falls back cleanly to single-stage config when multiStageEnabled is false', () => {
    const single = getEffectiveStages({
      ...MULTI_STAGE_CONFIG,
      multiStageEnabled: false,
      interviewType: 'hr',
      maxRounds: 4,
    });
    expect(single).toHaveLength(1);
    expect(single[0].type).toBe('hr');
    expect(single[0].rounds).toBe(4);
  });
});

describe('multi-stage & HR prompts and evaluation summaries', () => {
  it('builds distinct HR Screening persona and multi-stage handover prompt instructions', () => {
    const stage1HrPrompt = buildInterviewerSystemPrompt(MULTI_STAGE_CONFIG, 1, 0);
    expect(stage1HrPrompt).toContain('HR Screening');
    expect(stage1HrPrompt).toContain('salary expectations');
    expect(stage1HrPrompt).toContain('Stage 1 of 3');

    const stage2HandoverPrompt = buildInterviewerSystemPrompt(MULTI_STAGE_CONFIG, 1, 1);
    expect(stage2HandoverPrompt).toContain('Stage 2 of 3');
    expect(stage2HandoverPrompt).toContain('Technical Depth');
    expect(stage2HandoverPrompt).toContain('NEW interviewer joining for this stage');

    const hrHint = buildHintPrompt(MULTI_STAGE_CONFIG, [
      { id: '1', role: 'interviewer', content: 'What are your compensation expectations?', timestamp: 1 },
    ], 0);
    expect(hrHint).toContain('HR interview strategy');
  });

  it('includes stageSummaries in evaluation prompt/parser and exports stage breakdown to Markdown', () => {
    const evalPrompt = buildEvaluationPrompt(MULTI_STAGE_CONFIG, [
      {
        id: 'ai-1',
        role: 'interviewer',
        content: 'Why are you exploring new opportunities?',
        timestamp: 1,
        stageType: 'hr',
        stageIndex: 0,
      },
      {
        id: 'u-1',
        role: 'candidate',
        content: 'I want to lead end-to-end BLE architecture at scale.',
        timestamp: 2,
        stageType: 'hr',
        stageIndex: 0,
      },
    ]);
    expect(evalPrompt).toContain('"stageSummaries"');
    expect(evalPrompt).toContain('[Stage 1: HR Screening');

    const parsed = parseEvaluationResponse(`{
      "overallScore": 87,
      "recommendation": "Hire",
      "summary": "Strong across HR and technical panels.",
      "dimensions": {
        "technicalDepth": 88,
        "roleFit": 89,
        "communication": 85,
        "problemSolving": 86,
        "resumeAlignment": 87
      },
      "strengths": ["Clear motivation"],
      "improvements": ["Prepare sharper salary framing"],
      "questionReviews": [],
      "stageSummaries": [
        {
          "stageName": "HR Screening",
          "stageType": "hr",
          "score": 84,
          "verdict": "Pass",
          "highlights": "Constructive motivation and clear expectations.",
          "nextFocus": "Confirm notice period flexibility."
        }
      ]
    }`);

    expect(parsed.stageSummaries).toHaveLength(1);
    expect(parsed.stageSummaries?.[0].stageName).toBe('HR Screening');

    const historyItem: InterviewHistoryItem = {
      id: 'ms-1',
      createdAt: 1730000000000,
      durationSeconds: 600,
      providerLabel: 'Gemini · gemini-flash-latest',
      config: MULTI_STAGE_CONFIG,
      messages: [
        {
          id: 'ai-1',
          role: 'interviewer',
          content: 'Why AeroSense?',
          timestamp: 1,
          stageType: 'hr',
          stageIndex: 0,
        },
      ],
      report: parsed,
    };

    const md = exportReportToMarkdown(historyItem, 'en');
    expect(md).toContain('## Stage-by-Stage Hiring Committee Breakdown');
    expect(md).toContain('HR Screening (84/100 · Pass)');
    expect(md).toContain('[HR Screening & Culture / Salary Q&A]');
  });
});
