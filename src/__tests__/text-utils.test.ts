import { describe, expect, it } from 'vitest';
import { exportReportToMarkdown } from '@/lib/markdown-export';
import { formatDuration, stripMarkdownForSpeech } from '@/lib/text-utils';
import type { InterviewHistoryItem } from '@/lib/types';

describe('text-utils', () => {
  it('strips markdown formatting for natural speech synthesis', () => {
    const input = '## Tell me about\n- **Core architecture** and `Redis` caching';
    const cleaned = stripMarkdownForSpeech(input);
    expect(cleaned).not.toContain('##');
    expect(cleaned).not.toContain('**');
    expect(cleaned).not.toContain('`');
    expect(cleaned).toContain('Core architecture');
    expect(cleaned).toContain('Redis');
  });

  it('formats elapsed seconds as mm:ss', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
  });
});

describe('exportReportToMarkdown', () => {
  it('generates English markdown report by default and supports localized export', () => {
    const item: InterviewHistoryItem = {
      id: 's1',
      createdAt: 1730000000000,
      durationSeconds: 320,
      providerLabel: 'Gemini · gemini-2.5-flash',
      config: {
        targetRole: 'Frontend Engineer',
        seniority: 'mid',
        interviewType: 'technical',
        style: 'rigorous',
        language: 'en-US',
        maxRounds: 5,
        resumeText: 'React experience',
        jobDescription: 'Build web applications',
      },
      messages: [
        {
          id: 'm1',
          role: 'interviewer',
          content: 'Walk me through your flagship project.',
          timestamp: 1,
        },
        {
          id: 'm2',
          role: 'candidate',
          content: 'I led the collaborative editor optimization.',
          timestamp: 2,
        },
      ],
      report: {
        overallScore: 86,
        recommendation: 'Hire',
        summary: 'Strong fundamentals.',
        dimensions: {
          technicalDepth: 88,
          roleFit: 85,
          communication: 84,
          problemSolving: 87,
          resumeAlignment: 86,
        },
        strengths: ['Clear performance metrics'],
        improvements: ['Elaborate more on failure modes'],
        questionReviews: [],
      },
    };

    const enMd = exportReportToMarkdown(item);
    expect(enMd).toContain('# AI Mock Interview Evaluation Report — Frontend Engineer');
    expect(enMd).toContain('86 / 100');
    expect(enMd).toContain('Hire');
    expect(enMd).toContain('Walk me through your flagship project.');

    const zhMd = exportReportToMarkdown(item, 'zh-CN');
    expect(zhMd).toContain('# AI 模拟面试评估报告 — Frontend Engineer');
    expect(zhMd).toContain('**面试官**');
  });
});
