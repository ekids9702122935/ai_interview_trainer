import { describe, expect, it } from 'vitest';
import {
  buildInterviewerSystemPrompt,
  parseEvaluationResponse,
} from '@/lib/prompts/interview';
import type { InterviewConfig } from '@/lib/types';

const SAMPLE_CONFIG: InterviewConfig = {
  targetRole: 'Staff Backend Engineer',
  company: 'FinTech Labs',
  seniority: 'staff',
  interviewType: 'system-design',
  style: 'rigorous',
  language: 'en-US',
  maxRounds: 6,
  resumeText: 'Led settlement engine rewrite scaling throughput 4x.',
  jobDescription: 'Design highly available distributed services and ledger consistency.',
};

describe('buildInterviewerSystemPrompt', () => {
  it('embeds target role, company, resume, JD, and round progress', () => {
    const prompt = buildInterviewerSystemPrompt(SAMPLE_CONFIG, 2);
    expect(prompt).toContain('Staff Backend Engineer');
    expect(prompt).toContain('FinTech Labs');
    expect(prompt).toContain('Round 2 of 6');
    expect(prompt).toContain('settlement engine rewrite');
    expect(prompt).toContain('distributed services');
  });
});

describe('parseEvaluationResponse', () => {
  it('parses fenced JSON and clamps out-of-range scores', () => {
    const raw = `\`\`\`json
{
  "overallScore": 108,
  "recommendation": "Strong Hire",
  "summary": "Strong distributed systems background with clear metrics.",
  "dimensions": {
    "technicalDepth": 92,
    "roleFit": 88,
    "communication": -5,
    "problemSolving": 90,
    "resumeAlignment": 95
  },
  "strengths": ["Clear quantitative metrics", "Solid trade-off reasoning"],
  "improvements": ["Add disaster recovery drill details"],
  "questionReviews": [
    {
      "question": "How do you guarantee settlement idempotency?",
      "candidateSummary": "Used unique business idempotency keys and a state machine.",
      "feedback": "Complete and well-reasoned architecture.",
      "suggestedImprovement": "Discuss edge-case reconciliation under partial timeouts."
    }
  ]
}
\`\`\``;

    const report = parseEvaluationResponse(raw);
    expect(report.overallScore).toBe(100);
    expect(report.dimensions.communication).toBe(0);
    expect(report.recommendation).toBe('Strong Hire');
    expect(report.questionReviews).toHaveLength(1);
  });

  it('throws on non-JSON responses', () => {
    expect(() => parseEvaluationResponse('Sorry, no JSON here')).toThrow();
  });
});
