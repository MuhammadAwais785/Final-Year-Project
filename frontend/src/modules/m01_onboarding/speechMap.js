import { AREA_OF_TASK, NAMING_AREAS } from './baselineChecklist';
import { isScored, speechScore } from './baselineScoring';
import { speechLanguage, taskById } from './speechChecklist';

const sections = ['naming', 'repeat', 'sound'];

function mean(values) {
  const numbers = values.filter(Number.isFinite);
  return numbers.length ? Math.round(numbers.reduce((a, b) => a + b, 0) / numbers.length) : null;
}

function breakdown(responses) {
  const scored = responses.filter(isScored);
  const named = scored.filter((r) => r.result === 'said').length;
  return {
    attempted: scored.length, named, notYet: scored.length - named, score: speechScore(scored),
    unclear: responses.filter((r) => r.result === 'inconclusive').length,
    skipped: responses.filter((r) => r.result === 'skipped').length,
  };
}

// Derive the map from the versioned response list on both first use and restore.
// A repeated word is a separate listening task, not a second picture naming attempt.
export function speechMap(record) {
  const language = speechLanguage(record);
  if (!language) return null;
  const responses = record.responses || [];
  const scored = responses.filter(isScored);
  const bySection = sections.map((section) => ({
    section, ...breakdown(responses.filter((r) => taskById.get(r.taskId)?.section === section)),
  }));
  const areas = NAMING_AREAS.map((skill) => ({
    skill, ...breakdown(responses.filter((r) => AREA_OF_TASK[r.taskId] === skill)),
  }));
  const sounds = bySection.find((s) => s.section === 'sound');
  areas.push({ skill: 'sounds', ...sounds });
  const practice = scored.filter((r) => r.result === 'incorrect').map((r) => taskById.get(r.taskId)).filter(Boolean);
  return {
    ...breakdown(responses), language, responses, areas, sections: bySection,
    date: new Date(record.completedAt),
    clarity: mean(scored.map((r) => r.clarity)),
    responseMs: mean(scored.map((r) => r.responseMs)),
    practiceWords: [...new Set(practice.filter((t) => t.section !== 'sound').map((t) => t.item.id))],
    practiceSounds: practice.filter((t) => t.section === 'sound').map((t) => t.item.id),
  };
}
