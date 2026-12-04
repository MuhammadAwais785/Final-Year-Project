/**
 * Zero-dependency binary PDF 1.4 generator for child progress reports (M-10, CON-6).
 * Standard Type-1 Helvetica fonts support ASCII cleanly, so non-ASCII strings (e.g. Urdu names)
 * are preserved as readable ASCII-safe labels without corrupting the PDF stream.
 */

const ACTIVITY_LABELS = {
  object_naming: 'Object Naming',
  colour_matching: 'Colour Matching',
  sound_imitation: 'Sound Imitation'
};

const GOAL_LABELS = {
  weekly_words: 'Weekly Words',
  daily_minutes: 'Daily Minutes',
  skill: 'Focus Skill'
};

function toPdfSafeAscii(value, fallback = 'Learner') {
  const raw = String(value ?? '');
  const ascii = raw
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ascii || fallback;
}

function escapePdfText(text) {
  return toPdfSafeAscii(text, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Generates a downloadable binary PDF buffer from an analyticsService period report.
 */
function buildReportPdfBuffer(report) {
  const childName = toPdfSafeAscii(report.child?.name, 'Child Profile');
  const childAge = report.child?.age ?? '-';
  const periodRange = `${formatDate(report.range.startAt)} to ${formatDate(report.range.endAt)}`;

  const lines = [
    { font: 'F2', size: 18, text: 'Silent Screen Syndrome - Progress Report' },
    { font: 'F1', size: 11, text: `Learner: ${childName} (Age ${childAge})   |   Period: ${periodRange}` },
    { font: 'F1', size: 10, text: `Generated: ${formatDate(report.generatedAt)}` },
    { font: 'F1', size: 10, text: '--------------------------------------------------------------------------' },
    { font: 'F2', size: 13, text: 'Summary' },
    { font: 'F1', size: 11, text: `Sessions Completed: ${report.summary.completedSessions} (Total: ${report.summary.sessionsCount})` },
    { font: 'F1', size: 11, text: `Practice Time: ${report.summary.minutes} minutes` },
    { font: 'F1', size: 11, text: `Correct Responses: ${report.summary.correct} / ${report.summary.practiced} (${report.summary.accuracyPercent}%)` },
    { font: 'F1', size: 11, text: `Stars Earned in Period: ${report.summary.starsEarned}   |   Lifetime Stars: ${report.summary.totalStars}` },
    { font: 'F1', size: 11, text: `Calming Breaks Recorded: ${report.breaksCount}` },
    { font: 'F1', size: 10, text: ' ' },
    { font: 'F2', size: 13, text: 'Game Activity Breakdown' }
  ];

  for (const act of report.activityBreakdown || []) {
    const label = ACTIVITY_LABELS[act.activity] || act.activity;
    lines.push({
      font: 'F1',
      size: 10,
      text: `- ${label}: Level ${act.currentLevel} | Sessions: ${act.sessionsCount} | Accuracy: ${act.accuracyPercent}% | Stars: ${act.starsEarned}`
    });
  }

  lines.push({ font: 'F1', size: 10, text: ' ' });
  lines.push({ font: 'F2', size: 13, text: 'Learning Goals' });
  if (!report.goalProgress || report.goalProgress.length === 0) {
    lines.push({ font: 'F1', size: 10, text: '- No learning goals configured yet.' });
  } else {
    for (const gp of report.goalProgress) {
      const name = gp.goal.skill
        ? `${GOAL_LABELS.skill} (${gp.goal.skill})`
        : (GOAL_LABELS[gp.goal.type] || gp.goal.type);
      const targetStr = gp.target ? `${gp.current}/${gp.target}` : `${gp.current} sessions`;
      lines.push({ font: 'F1', size: 10, text: `- ${name}: ${targetStr} (${gp.percent}%)` });
    }
  }

  if (report.topHintedPrompts && report.topHintedPrompts.length > 0) {
    lines.push({ font: 'F1', size: 10, text: ' ' });
    lines.push({ font: 'F2', size: 13, text: 'Prompts Where Hints Helped Most' });
    for (const item of report.topHintedPrompts) {
      lines.push({
        font: 'F1',
        size: 10,
        text: `- ${toPdfSafeAscii(item.promptId, 'prompt')}: ${item.hints} hint(s) across ${item.attempts} attempt(s)`
      });
    }
  }

  if (report.stressOverview && report.stressOverview.weeklyCount > 0) {
    lines.push({ font: 'F1', size: 10, text: ' ' });
    lines.push({ font: 'F2', size: 13, text: 'Derived Calm & Stress Indicators (Consent-Gated)' });
    lines.push({
      font: 'F1',
      size: 10,
      text: `- Check-ins: ${report.stressOverview.weeklyCount} | Latest Avg: ${report.stressOverview.latestAvgStress}% | Latest Peak: ${report.stressOverview.latestPeakStress}%`
    });
  }

  lines.push({ font: 'F1', size: 10, text: ' ' });
  lines.push({ font: 'F1', size: 10, text: '--------------------------------------------------------------------------' });
  lines.push({
    font: 'F2',
    size: 10,
    text: `Notice (CON-6): ${report.disclaimer.en}`
  });

  // Paginate lines across portrait US Letter pages (612 x 792 pt).
  const pages = [];
  let y = 748;
  let current = [];
  for (const line of lines) {
    if (y < 60) {
      pages.push(current);
      current = [];
      y = 748;
    }
    current.push({ ...line, y });
    y -= line.size + 7;
  }
  if (current.length > 0) pages.push(current);

  const objects = [];
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
  const pageObjIds = pages.map((_, idx) => 5 + idx * 2);

  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  for (let i = 0; i < pages.length; i++) {
    const contentId = 5 + i * 2 + 1;
    const ops = ['BT'];
    for (const item of pages[i]) {
      ops.push(`/${item.font} ${item.size} Tf`);
      ops.push(`1 0 0 1 48 ${item.y} Tm`);
      ops.push(`(${escapePdfText(item.text)}) Tj`);
    }
    ops.push('ET');
    const stream = ops.join('\n');

    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

module.exports = { buildReportPdfBuffer, escapePdfText };
