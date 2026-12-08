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

  lines.push(labels.transcriptHeading, '');
  messages.forEach((entry) => {
    const speaker =
      entry.role === 'interviewer' ? labels.interviewerSpeaker : labels.candidateSpeaker;
    lines.push(`**${speaker}**: ${entry.content}`, '');
  });

  return lines.join('\n');
}
