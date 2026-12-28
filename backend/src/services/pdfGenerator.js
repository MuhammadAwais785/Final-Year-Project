/**
 * Zero-dependency binary PDF 1.4 generator for child progress reports (M-10, CON-6).
 * Standard Type-1 Helvetica fonts support ASCII cleanly, so non-ASCII strings (e.g. Urdu names)
 * are preserved as readable ASCII-safe labels without corrupting the PDF stream.
 */

const { planEndDate } = require('../shared/goalPolicy');
const { formatAccuracy } = require('../shared/speechScoring');

const ACTIVITY_LABELS = {
  object_naming: 'Object Naming',
  colour_matching: 'Colour Matching',
  sound_imitation: 'Sound Imitation'
};

const GOAL_LABELS = {
  weekly_words: 'Weekly Words',
  daily_minutes: 'Practice today (min)',
  skill: 'Focus Skill'
};

const SKILL_LABELS = {
  en: { naming_objects: 'Everyday objects', naming_animals: 'Animals', naming_food: 'Food and drinks', colours: 'Colours', sounds: 'Copying sounds' },
  ur: { naming_objects: 'روزمرہ کی چیزیں', naming_animals: 'جانور', naming_food: 'کھانے پینے کی چیزیں', colours: 'رنگ', sounds: 'آوازیں دہرانا' }
};

function describeGoal({ goal, current, target, percent, status, weeksMet, frequencyMet }, urdu = false) {
  const labels = urdu
    ? { weekly_words: 'ہفتہ وار الفاظ', daily_minutes: 'آج کی مشق (منٹ)', skill: 'خاص مہارت' }
    : GOAL_LABELS;
  if (goal.plan) {
    const { title, frequency, weeks } = goal.plan;
    const daily = goal.type === 'daily_minutes';
    const dailyLabel = daily && status !== 'active' ? (urdu ? 'روزانہ کی مشق (منٹ)' : 'Daily practice (min)') : labels[goal.type];
    const name = title || SKILL_LABELS[urdu ? 'ur' : 'en'][goal.skill] || dailyLabel;
    const end = planEndDate(goal.plan);
    const state = { active: 'جاری', completed: 'مکمل', expired: 'مدت ختم', closed: 'بند' };
    const value = urdu
      ? `${current}/${target} · ${frequencyMet}/${frequency} ${daily ? 'دن' : 'سیشن'} · ${weeksMet}/${weeks} کامیاب ہفتے · ${state[status]} · اختتام ${end}`
      : `${current}/${target} | ${frequencyMet}/${frequency} ${daily ? 'days' : 'sessions'} | ${weeksMet}/${weeks} weeks met | ${status} | End ${end}`;
    return { name, value };
  }
  if (goal.type === 'skill') {
    const name = SKILL_LABELS[urdu ? 'ur' : 'en'][goal.skill] || labels.skill;
    if (goal.skill === 'sounds') {
      const value = urdu ? `گزشتہ 7 دنوں میں ${current} مختلف آوازیں یا الفاظ دہرائے`
        : `${current} different ${current === 1 ? 'prompt' : 'prompts'} copied in 7 days`;
      return { name, value };
    }
    const value = urdu ? `گزشتہ 7 دنوں میں ${current} مختلف نام درست بتائے`
      : `${current} different ${current === 1 ? 'name' : 'names'} said correctly in 7 days`;
    return { name, value };
  }
  return { name: labels[goal.type] || goal.type, value: `${current}/${target} (${percent}%)` };
}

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

const clarityLabels = {
  en: { recognized: 'Correct', partial: 'Close', incorrect: 'Try again' },
  ur: { recognized: 'درست', partial: 'قریب', incorrect: 'مزید مشق' }
};

function clarityLine(row, language) {
  const time = new Date(row.at).toISOString().slice(0, 19).replace('T', ' ');
  const target = (row.promptId || 'prompt').replace(/_/g, ' ');
  return `${time} UTC | ${target} | ${row.score}/100 | ${clarityLabels[language][row.status]}`;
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
    { font: 'F1', size: 11, text: `Questions practised: ${report.summary.practiced} | Scored accuracy: ${formatAccuracy(report.summary, 'N/A')}` },
    { font: 'F1', size: 11, text: `Correct without help: ${report.summary.independent}` },
    { font: 'F1', size: 11, text: `New words: ${report.summary.newWords ?? 0}` },
    { font: 'F1', size: 11, text: `Close answers: ${report.summary.partialMatches}` },
    { font: 'F1', size: 11, text: `Stars Earned in Period: ${report.summary.starsEarned}   |   Lifetime Stars: ${report.summary.totalStars}` },
    ...(report.breaksCount == null ? [] : [{ font: 'F1', size: 11, text: `Calming Breaks Recorded: ${report.breaksCount}` }]),
    { font: 'F1', size: 10, text: ' ' },
    { font: 'F2', size: 13, text: 'Game Activity Breakdown' }
  ];

  for (const act of report.activityBreakdown || []) {
    const label = ACTIVITY_LABELS[act.activity] || act.activity;
    lines.push({
      font: 'F1',
      size: 10,
      text: `- ${label}: Level ${act.currentLevel} | Sessions: ${act.sessionsCount} | Accuracy: ${formatAccuracy(act, 'N/A')} | Stars: ${act.starsEarned}`
    });
  }

  lines.push({ font: 'F1', size: 10, text: ' ' });
  lines.push({ font: 'F2', size: 13, text: 'Learning Goals' });
  if (!report.goalProgress || report.goalProgress.length === 0) {
    lines.push({ font: 'F1', size: 10, text: '- No learning goals configured yet.' });
  } else {
    for (const gp of report.goalProgress) {
      const { name, value } = describeGoal(gp);
      const label = toPdfSafeAscii(name, SKILL_LABELS.en[gp.goal.skill] || 'Goal');
      lines.push({ font: 'F1', size: 10, text: `- ${label}` });
      lines.push({ font: 'F1', size: 10, text: `  ${value}` });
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

  if (report.clarity?.length) {
    lines.push({ font: 'F2', size: 13, text: 'Clarity scores by attempt' });
    lines.push({ font: 'F1', size: 10, text: 'Estimated matches with the target. Each scored retry appears separately.' });
    for (const row of report.clarity) {
      lines.push({ font: 'F1', size: 9, text: clarityLine(row, 'en') });
    }
  }

  if (report.language === 'ur' || report.lang === 'ur' || /[^\x20-\x7E]/.test(String(report.child?.name || ''))) {
    lines.push({ font: 'F1', size: 10, text: ' ' });
    lines.push({
      font: 'F1',
      size: 9,
      text: 'Note: For full Urdu RTL script typography, export with ?format=html.'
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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a print-ready standalone HTML progress report supporting English (LTR) and Urdu (RTL).
 */
function buildReportHtml(report) {
  const isUrdu = (report.language || report.lang) === 'ur';
  const dir = isUrdu ? 'rtl' : 'ltr';
  const langAttr = isUrdu ? 'ur' : 'en';
  const clarityHtml = report.clarity?.length
    ? `<section><h2>${isUrdu ? 'ہر کوشش کا اسکور' : 'Clarity scores by attempt'}</h2>
      <p>${isUrdu ? 'ہر جانچی گئی کوشش کا الگ تخمینہ ہے۔' : 'Each scored retry appears separately.'}</p>
      <table><tbody>${report.clarity.map((row) =>
        `<tr><td dir="ltr">${escapeHtml(clarityLine(row, langAttr))}</td></tr>`).join('')}</tbody></table></section>`
    : '';
  const childName = escapeHtml(report.child?.name || (isUrdu ? 'بچہ' : 'Child Profile'));
  const childAge = escapeHtml(report.child?.age ?? '-');
  const periodRange = `${escapeHtml(formatDate(report.range.startAt))} - ${escapeHtml(formatDate(report.range.endAt))}`;
  const generated = escapeHtml(formatDate(report.generatedAt));

  const actLabels = isUrdu
    ? { object_naming: 'اشیاء کے نام', colour_matching: 'رنگ ملائیں', sound_imitation: 'آواز دہرائیں' }
    : ACTIVITY_LABELS;

  const activityRows = (report.activityBreakdown || [])
    .map((act) => `
      <tr>
        <td>${escapeHtml(actLabels[act.activity] || act.activity)}</td>
        <td>${escapeHtml(act.currentLevel)}</td>
        <td>${escapeHtml(act.sessionsCount)}</td>
        <td dir="ltr">${escapeHtml(formatAccuracy(act))}</td>
        <td>${escapeHtml(act.starsEarned)}</td>
      </tr>`)
    .join('');

  const goalsHtml = !report.goalProgress || report.goalProgress.length === 0
    ? `<p class="muted">${isUrdu ? 'ابھی تک کوئی سیکھنے کا ہدف مقرر نہیں کیا گیا۔' : 'No learning goals configured yet.'}</p>`
    : `<ul>${report.goalProgress.map((gp) => {
      const { name, value } = describeGoal(gp, isUrdu);
      return `<li><strong>${escapeHtml(name)}</strong> · ${escapeHtml(value)}</li>`;
    }).join('')}</ul>`;

  const hintsHtml = report.topHintedPrompts && report.topHintedPrompts.length > 0
    ? `<section>
        <h2>${isUrdu ? 'جن الفاظ میں اشارے مددگار رہے' : 'Prompts Where Hints Helped Most'}</h2>
        <ul>${report.topHintedPrompts.map((item) => `<li><strong>${escapeHtml(item.promptId)}</strong>: ${escapeHtml(item.hints)} hints / ${escapeHtml(item.attempts)} attempts</li>`).join('')}</ul>
      </section>`
    : '';

  const stressHtml = report.stressOverview && report.stressOverview.weeklyCount > 0
    ? `<section>
        <h2>${isUrdu ? 'سکون اور دباؤ کے اشارے (اجازت کے ساتھ)' : 'Derived Calm & Stress Indicators (Consent-Gated)'}</h2>
        <p>${escapeHtml(report.stressOverview.weeklyCount)} check-ins | Avg ${escapeHtml(report.stressOverview.latestAvgStress)}% | Peak ${escapeHtml(report.stressOverview.latestPeakStress)}%</p>
      </section>`
    : '';

  const disclaimer = escapeHtml(isUrdu
    ? (report.disclaimer?.ur || report.disclaimer?.en || '')
    : (report.disclaimer?.en || ''));

  return `<!DOCTYPE html>
<html lang="${langAttr}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${isUrdu ? 'پیش رفت رپورٹ' : 'Progress Report'} - ${childName}</title>
  <style>
    body { font-family: ${isUrdu ? "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', 'Segoe UI', Tahoma, sans-serif" : "'Segoe UI', Arial, sans-serif"}; color: #1f2937; margin: 32px auto; max-width: 780px; line-height: 1.65; padding: 0 20px; }
    header { border-bottom: 2px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 20px; }
    h1 { margin: 0 0 6px; font-size: 22px; color: #0f172a; }
    h2 { font-size: 16px; color: #0f172a; margin: 22px 0 8px; border-bottom: 1px solid #f1f5f9; padding-bottom: 4px; }
    .meta { color: #475569; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; margin: 12px 0; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
    .card-label { font-size: 12px; color: #64748b; }
    .card-val { font-size: 18px; font-weight: 700; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: ${isUrdu ? 'right' : 'left'}; }
    th { background: #f1f5f9; }
    .muted { color: #64748b; font-size: 14px; }
    footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #475569; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <header>
    <h1>${isUrdu ? 'بچے کی پیش رفت کی رپورٹ' : 'Silent Screen Syndrome - Progress Report'}</h1>
    <div class="meta">${isUrdu ? 'نام' : 'Learner'}: <strong>${childName}</strong> (${isUrdu ? 'عمر' : 'Age'} ${childAge}) &nbsp;|&nbsp; ${isUrdu ? 'مدت' : 'Period'}: ${periodRange} &nbsp;|&nbsp; ${isUrdu ? 'تاریخ' : 'Generated'}: ${generated}</div>
  </header>
  <section>
    <h2>${isUrdu ? 'خلاصہ' : 'Summary'}</h2>
    <div class="grid">
      <div class="card"><div class="card-label">${isUrdu ? 'مکمل سیشن' : 'Completed Sessions'}</div><div class="card-val">${escapeHtml(report.summary.completedSessions)} / ${escapeHtml(report.summary.sessionsCount)}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'مشق کا وقت' : 'Practice Minutes'}</div><div class="card-val">${escapeHtml(report.summary.minutes)}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'نئے الفاظ' : 'New words'}</div><div class="card-val">${escapeHtml(report.summary.newWords ?? 0)}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'جانچے گئے جوابات میں درست' : 'Scored accuracy'}</div><div dir="ltr" class="card-val">${escapeHtml(formatAccuracy(report.summary))}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'مشق کے سوالات' : 'Questions practised'}</div><div class="card-val">${escapeHtml(report.summary.practiced)}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'بغیر مدد کے درست جواب' : 'Correct without help'}</div><div class="card-val">${escapeHtml(report.summary.independent)}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'درست جواب کے قریب' : 'Close answers'}</div><div class="card-val">${escapeHtml(report.summary.partialMatches)}</div></div>
      <div class="card"><div class="card-label">${isUrdu ? 'ستارے' : 'Stars Earned'}</div><div class="card-val">${escapeHtml(report.summary.starsEarned)} (${escapeHtml(report.summary.totalStars)})</div></div>
    </div>
  </section>
  <section>
    <h2>${isUrdu ? 'کھیل کی کارکردگی' : 'Game Activity Breakdown'}</h2>
    <table>
      <thead><tr><th>${isUrdu ? 'سرگرمی' : 'Activity'}</th><th>${isUrdu ? 'درجہ' : 'Level'}</th><th>${isUrdu ? 'سیشن' : 'Sessions'}</th><th>${isUrdu ? 'درستگی' : 'Accuracy'}</th><th>${isUrdu ? 'ستارے' : 'Stars'}</th></tr></thead>
      <tbody>${activityRows}</tbody>
    </table>
  </section>
  <section>
    <h2>${isUrdu ? 'سیکھنے کے اہداف' : 'Learning Goals'}</h2>
    ${goalsHtml}
  </section>
  ${hintsHtml}
  ${stressHtml}
  ${clarityHtml}
  <footer><strong>${isUrdu ? 'نوٹ (CON-6)' : 'Notice (CON-6)'}:</strong> ${disclaimer}</footer>
</body>
</html>`;
}

module.exports = { buildReportPdfBuffer, buildReportHtml, escapePdfText, escapeHtml };
