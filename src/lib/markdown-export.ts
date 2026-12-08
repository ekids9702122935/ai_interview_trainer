import { DEFAULT_UI_LOCALE, getDateLocale, getMessages } from '@/lib/i18n';
import { formatDuration } from '@/lib/text-utils';
import type { InterviewHistoryItem, UiLocale } from '@/lib/types';

export function exportReportToMarkdown(
  item: InterviewHistoryItem,
  locale: UiLocale = DEFAULT_UI_LOCALE
): string {
  const { config, report, messages, createdAt, durationSeconds, providerLabel } = item;
  const msg = getMessages(locale).report;
  const labels = msg.markdownLabels;
  const dateStr = new Date(createdAt).toLocaleString(getDateLocale(locale));

  const lines: string[] = [
    labels.reportTitle(config.targetRole),
    '',
    `- **${labels.interviewTime}**: ${dateStr}`,
    `- **${labels.duration}**: ${formatDuration(durationSeconds)}`,
    `- **${labels.modelUsed}**: ${providerLabel}`,
    `- **${labels.overallScore}**: ${report.overallScore} / 100`,
    `- **${labels.recommendation}**: ${report.recommendation}`,
    '',
    labels.summaryHeading,
    '',
    report.summary,
    '',
    labels.dimensionsHeading,
    '',
    `| ${labels.dimensionCol} | ${labels.scoreCol} |`,
    `| --- | --- |`,
    `| ${msg.dimensionLabels.technicalDepth} | ${report.dimensions.technicalDepth} |`,
    `| ${msg.dimensionLabels.roleFit} | ${report.dimensions.roleFit} |`,
    `| ${msg.dimensionLabels.communication} | ${report.dimensions.communication} |`,
    `| ${msg.dimensionLabels.problemSolving} | ${report.dimensions.problemSolving} |`,
    `| ${msg.dimensionLabels.resumeAlignment} | ${report.dimensions.resumeAlignment} |`,
    '',
    labels.strengthsHeading,
    '',
    ...(report.strengths.length > 0
      ? report.strengths.map((s) => `- ${s}`)
      : [`- ${labels.noRecords}`]),
    '',
    labels.improvementsHeading,
    '',
    ...(report.improvements.length > 0
      ? report.improvements.map((s) => `- ${s}`)
      : [`- ${labels.noRecords}`]),
    '',
    labels.reviewsHeading,
    '',
  ];

  if (report.questionReviews.length === 0) {
    lines.push(labels.noReviews, '');
  } else {
    report.questionReviews.forEach((review, index) => {
      lines.push(
        `### Q${index + 1}: ${review.question}`,
        '',
        `- **${labels.candidateSummary}**: ${review.candidateSummary || '—'}`,
        `- **${labels.feedback}**: ${review.feedback || '—'}`,
        `- **${labels.suggestedImprovement}**: ${review.suggestedImprovement || '—'}`,
        ''
      );
    });
  }

  if (report.languageCoaching) {
    const lc = report.languageCoaching;
    lines.push(
      labels.languageSectionHeading,
      '',
      `- **${labels.fluencyLabel}**: ${lc.fluencyScore} / 100`,
      `- **${labels.vocabularyLabel}**: ${lc.vocabularyScore} / 100`,
      `- **${labels.grammarLabel}**: ${lc.grammarClarityScore} / 100`,
      '',
      lc.overallLanguageFeedback,
      ''
    );

    if (lc.recurringIssues.length > 0) {
      lines.push(labels.recurringHeading, '');
      lc.recurringIssues.forEach((issue) => lines.push(`- ${issue}`));
      lines.push('');
    }

    if (lc.keyUpgrades.length > 0) {
      lines.push(labels.upgradesHeading, '');
      lc.keyUpgrades.forEach((up) => {
        lines.push(`- "${up.original}" -> **"${up.polished}"** (${up.nativeNote})`);
      });
      lines.push('');
    }
  }

  if (report.stageSummaries && report.stageSummaries.length > 0) {
    lines.push(labels.stageBreakdownHeading, '');
    report.stageSummaries.forEach((st) => {
      lines.push(
        `### ${st.stageName} (${st.score}/100 · ${st.verdict})`,
        '',
        st.highlights ? `- **${msg.stageHighlightsLabel}**: ${st.highlights}` : '',
        st.nextFocus ? `- **${msg.stageNextFocusLabel}**: ${st.nextFocus}` : '',
        ''
      );
    });
  }

  const uiInterview = getMessages(locale).interview;
  const setupTypeLabels = getMessages(locale).setup.interviewTypeOptions;
  lines.push(labels.transcriptHeading, '');
  messages.forEach((entry, idx) => {
    const speaker =
      entry.role === 'interviewer' ? labels.interviewerSpeaker : labels.candidateSpeaker;
    const stageTag =
      entry.stageType && (config.multiStageEnabled || (entry.stageIndex ?? 0) > 0)
        ? ` [${setupTypeLabels[entry.stageType]}]`
        : '';
    lines.push(`### ${idx + 1}. **${speaker}**${stageTag}`, '', entry.content, '');

    if (entry.translation?.translation) {
      lines.push(`- **${uiInterview.translationLabel}**: ${entry.translation.translation}`);
      if (entry.translation.keyTerms.length > 0) {
        lines.push(
          `  - **${uiInterview.keyTermsLabel}**: ${entry.translation.keyTerms
            .map((t) => `${t.term} (${t.meaning})`)
            .join('; ')}`
        );
      }
      lines.push('');
    }

    if (entry.hint) {
      lines.push(`- **${msg.savedHintLabel}**:`, '', entry.hint, '');
    }

    if (entry.languageAlert?.usedOffTargetLanguage) {
      lines.push(
        `- **${uiInterview.offTargetLoggedBadge(entry.languageAlert.detectedLanguage)}**`,
        ''
      );
    }

    if (entry.languageFeedback) {
      const lf = entry.languageFeedback;
      lines.push(
        `- **${uiInterview.coachHeading}** (${uiInterview.fluencyScore(lf.fluencyScore)})`
      );
      if (lf.questionClarification) {
        lines.push(`  - **${uiInterview.questionClarificationLabel}**: ${lf.questionClarification}`);
      }
      if (lf.nextStepGuide) {
        lines.push(`  - **${uiInterview.nextStepGuideLabel}**: ${lf.nextStepGuide}`);
      }
      lines.push(`  - **${uiInterview.polishedLabel}**: ${lf.naturalRewrite}`);
      if (lf.recoveryPhrases && lf.recoveryPhrases.length > 0) {
        lines.push(`  - **${uiInterview.recoveryPhrasesLabel}**: ${lf.recoveryPhrases.join(' | ')}`);
      }
      lf.upgrades.forEach((up) => {
        lines.push(
          `  - ${up.original ? `~~${up.original}~~ -> ` : ''}**${up.improved}**${up.explanation ? ` (${up.explanation})` : ''}`
        );
      });
      if (lf.tip) {
        lines.push(`  - **${uiInterview.tipLabel}** ${lf.tip}`);
      }
      lines.push('');
    }
  });

  return lines.join('\n');
}
