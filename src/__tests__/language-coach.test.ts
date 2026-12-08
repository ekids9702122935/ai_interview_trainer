import { describe, expect, it } from 'vitest';
import { exportReportToMarkdown } from '@/lib/markdown-export';
import {
  buildEvaluationPrompt,
  buildExpressHelperPrompt,
  buildHintPrompt,
  buildInterviewerSystemPrompt,
  buildLanguageCoachPrompt,
  buildTranslatePrompt,
  parseEvaluationResponse,
  parseExpressHelperResponse,
  parseLanguageCoachResponse,
  parseTranslateResponse,
} from '@/lib/prompts/interview';
import type { InterviewConfig, InterviewHistoryItem } from '@/lib/types';

const NON_NATIVE_CONFIG: InterviewConfig = {
  targetRole: 'Senior Frontend Engineer',
  company: 'Cloud Labs',
  seniority: 'senior',
  interviewType: 'technical',
  style: 'rigorous',
  language: 'en-US',
  maxRounds: 6,
  resumeText: 'Built collaborative web editor with React and CRDTs.',
  jobDescription: 'Optimize large-scale web performance.',
  nonNativeCoach: {
    enabled: true,
    nativeLanguage: 'zh-CN',
    autoFeedback: true,
  },
};

describe('non-native prompts', () => {
  it('includes non-native coaching guidance in system and hint prompts', () => {
    const sys = buildInterviewerSystemPrompt(NON_NATIVE_CONFIG, 1);
    expect(sys).toContain('Non-Native Practice Mode');
    expect(sys).toContain('Simplified Chinese');

    const hint = buildHintPrompt(NON_NATIVE_CONFIG, [
      { id: '1', role: 'interviewer', content: 'How did you optimize rendering?', timestamp: 1 },
    ]);
    expect(hint).toContain('Non-Native Speaker Mode is active');
    expect(hint).toContain('starter phrases');
  });

  it('builds and parses language coach feedback with score clamping', () => {
    const prompt = buildLanguageCoachPrompt(
      NON_NATIVE_CONFIG,
      'How did you reduce latency?',
      'I use virtual list to make page fast.'
    );
    expect(prompt).toContain('Senior Frontend Engineer');
    expect(prompt).toContain('Simplified Chinese');

    const parsed = parseLanguageCoachResponse(`\`\`\`json
{
  "fluencyScore": 115,
  "naturalRewrite": "I implemented windowing to cut rendering latency by 80%.",
  "upgrades": [
    {
      "original": "make page fast",
      "improved": "cut rendering latency",
      "explanation": "使用具体技术动词 cut rendering latency 更地道。"
    }
  ],
  "tip": "注意统一过去时态。"
}
\`\`\``);

    expect(parsed.fluencyScore).toBe(100);
    expect(parsed.naturalRewrite).toContain('windowing');
    expect(parsed.upgrades).toHaveLength(1);
    expect(parsed.upgrades[0].improved).toBe('cut rendering latency');

    const rescueParsed = parseLanguageCoachResponse(`{
      "fluencyScore": 52,
      "detectedLanguage": "Chinese",
      "offTargetLanguage": true,
      "questionClarification": "面試官在問你如何避免前端長列表卡頓。",
      "naturalRewrite": "We used list virtualization so only visible rows are mounted in the DOM.",
      "recoveryPhrases": [
        "Sorry, let me switch back to English—what I meant is we used list virtualization.",
        "To clarify, could you repeat the second part of your question?"
      ],
      "nextStepGuide": "先用英文確認結論，再補上前後效能指標。",
      "upgrades": [],
      "tip": "遇到專有名詞卡住時先用簡單英文描述效果。"
    }`);
    expect(rescueParsed.offTargetLanguage).toBe(true);
    expect(rescueParsed.questionClarification).toContain('長列表');
    expect(rescueParsed.recoveryPhrases).toHaveLength(2);
    expect(rescueParsed.nextStepGuide).toContain('英文');
  });

  it('builds and parses express helper suggestions and key vocabulary', () => {
    const prompt = buildExpressHelperPrompt(
      NON_NATIVE_CONFIG,
      '我把加载时间降低了80%',
      'Tell me about performance gains.'
    );
    expect(prompt).toContain('我把加载时间降低了80%');

    const parsed = parseExpressHelperResponse(`{
      "suggestions": [
        {
          "style": "Concise",
          "expression": "I reduced initial load time by 80%.",
          "note": "简洁直接表达核心指标。"
        }
      ],
      "keyVocabulary": [
        { "term": "initial load time", "meaning": "首屏加载时间" }
      ]
    }`);

    expect(parsed.suggestions).toHaveLength(1);
    expect(parsed.keyVocabulary[0].term).toBe('initial load time');
  });

  it('builds and parses translation responses', () => {
    const prompt = buildTranslatePrompt('Walk me through a trade-off you made.', 'en-US', 'zh-CN');
    expect(prompt).toContain('English');
    expect(prompt).toContain('Simplified Chinese');

    const parsed = parseTranslateResponse(`{
      "translation": "请带我回顾一次你做过的技术权衡。",
      "keyTerms": [{ "term": "trade-off", "meaning": "权衡取舍" }]
    }`);
    expect(parsed.translation).toContain('技术权衡');
    expect(parsed.keyTerms).toHaveLength(1);
  });
});

describe('evaluation languageCoaching support', () => {
  it('parses optional languageCoaching section and exports it to Markdown', () => {
    const evalPrompt = buildEvaluationPrompt(NON_NATIVE_CONFIG, [
      { id: 'm1', role: 'interviewer', content: 'Explain CRDT sync.', timestamp: 1 },
      { id: 'm2', role: 'candidate', content: 'I used incremental CRDT merge.', timestamp: 2 },
    ]);
    expect(evalPrompt).toContain('"languageCoaching"');

    const report = parseEvaluationResponse(`{
      "overallScore": 84,
      "recommendation": "Hire",
      "summary": "Good architecture reasoning.",
      "dimensions": {
        "technicalDepth": 86,
        "roleFit": 85,
        "communication": 80,
        "problemSolving": 86,
        "resumeAlignment": 84
      },
      "strengths": ["Clear architecture"],
      "improvements": ["Use more precise metrics"],
      "questionReviews": [],
      "languageCoaching": {
        "fluencyScore": 74,
        "vocabularyScore": 78,
        "grammarClarityScore": 76,
        "overallLanguageFeedback": "技术关键词准确，但时态偶有混用。",
        "recurringIssues": ["过去时与现在时混用"],
        "keyUpgrades": [
          {
            "original": "I do a refactor",
            "polished": "I spearheaded a refactor",
            "nativeNote": "在简历成果中用 spearheaded 更有主导感。"
          }
        ]
      }
    }`);

    expect(report.languageCoaching?.fluencyScore).toBe(74);
    expect(report.languageCoaching?.keyUpgrades[0].polished).toBe('I spearheaded a refactor');

    const historyItem: InterviewHistoryItem = {
      id: 'h1',
      createdAt: 1730000000000,
      durationSeconds: 180,
      providerLabel: 'Gemini · gemini-2.5-flash',
      config: NON_NATIVE_CONFIG,
      messages: [
        {
          id: 'ai-1',
          role: 'interviewer',
          content: 'Could you walk me through taking a BLE board into mass production?',
          timestamp: 1730000001000,
          translation: {
            translation: '請介紹你將 BLE 電路板導入量產的流程。',
            keyTerms: [{ term: 'mass production', meaning: '大量生產' }],
          },
          hint: 'Mention schematic review, DFM checks, and factory test fixtures.',
        },
        {
          id: 'u-1',
          role: 'candidate',
          content: 'Um, I designed the BLE firmware and extended board.',
          timestamp: 1730000002000,
          languageAlert: {
            detectedLanguage: 'Chinese',
            usedOffTargetLanguage: true,
            needsRescue: true,
            reason: 'off_target_language',
          },
          languageFeedback: {
            fluencyScore: 62,
            questionClarification: '面試官想了解從原理圖到量產的完整步驟。',
            nextStepGuide: '先講架構再補上測試夾具與良率數據。',
            naturalRewrite:
              'I led the Zephyr BLE firmware and designed an MCU expansion board for production testing.',
            recoveryPhrases: [
              'Let me walk through the firmware and production bring-up step by step.',
            ],
            upgrades: [
              {
                original: 'do a firmware',
                improved: 'developed the BLE firmware',
                explanation: 'Use developed/led instead of do.',
              },
            ],
            tip: 'Keep sentences crisp.',
          },
        },
      ],
      report,
    };
    const md = exportReportToMarkdown(historyItem, 'en');
    expect(md).toContain('## Non-Native Language & Fluency Assessment');
    expect(md).toContain('I spearheaded a refactor');
    expect(md).toContain('Saved AI Answer Hint');
    expect(md).toContain('DFM checks');
    expect(md).toContain('請介紹你將 BLE 電路板導入量產的流程');
    expect(md).toContain('Detected Chinese');
    expect(md).toContain('I led the Zephyr BLE firmware');
  });

  it('remains backward-compatible when languageCoaching is omitted or null', () => {
    const report = parseEvaluationResponse(`{
      "overallScore": 82,
      "recommendation": "Hire",
      "summary": "Solid.",
      "dimensions": {
        "technicalDepth": 82,
        "roleFit": 82,
        "communication": 82,
        "problemSolving": 82,
        "resumeAlignment": 82
      },
      "languageCoaching": null
    }`);

    expect(report.languageCoaching).toBeUndefined();
  });
});
