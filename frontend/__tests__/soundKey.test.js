import { soundKey, scoreImitation } from '../src/modules/m04_speech_ai/ClarityScorer';
import { resultFromRecording, transcriptConfidence } from '../src/modules/m04_speech_ai/whisperEngine';
import { SOUND_IMITATION } from '../src/modules/m03_games/soundContent';

const passes = (heard, target, level) => scoreImitation(heard, target, level).score >= (level === 1 ? 40 : 50);

describe('soundKey (BR-16)', () => {
  test('folds spellings to one sound', () => {
    expect(soundKey('ma-ma')).toBe(soundKey('mama'));
    expect(soundKey('Oh.')).toBe(soundKey('oo'));
    expect(soundKey('پا')).toBe(soundKey('باہ'));
    expect(soundKey('bbaa')).toBe('ba');
    expect(soundKey('baba')).toBe('baba');
  });
});

describe('scoreImitation by sound, levels 1-2', () => {
  test.each([
    ['او', 'آو', 1], ['او', 'ہو', 1], ['پا', 'باہ', 1], ['آ', 'آہ', 1], ['ما', 'مہ', 1],
    ['oo', 'Oh.', 1], ['ee', 'E.', 1], ['aa', 'Ah.', 1], ['pa', 'Ba', 1],
    ['ma-ma', 'mama', 2], ['ba-ba', 'Baba', 2],
  ])('%s heard as %s passes', (target, heard, level) => {
    expect(passes(heard, [target], level)).toBe(true);
  });

  test.each([
    ['آ', 'ای'], ['آ', 'او'], ['ee', 'Oh'], ['ma', 'Na'],
  ])('%s heard as %s does not pass level 1', (target, heard) => {
    expect(passes(heard, [target], 1)).toBe(false);
  });

  // Known: p and b are one phoneme by design, so ba/pa and ba-ba/pa-pa share a key.
  test('only the known ba/pa sound keys collide at the same level', () => {
    const collisions = [];
    [1, 2].forEach((level) => ['en', 'ur'].forEach((lang) => {
      const seen = {};
      SOUND_IMITATION.items.filter((i) => i.level === level).forEach((i) => {
        const k = soundKey(i[lang].word);
        if (seen[k]) collisions.push(`${level}/${lang}: ${seen[k]} = ${i.id}`);
        seen[k] = i.id;
      });
    }));
    expect(collisions).toEqual(['1/en: ba = pa', '1/ur: ba = pa', '2/en: ba-ba = pa-pa', '2/ur: ba-ba = pa-pa']);
  });
});

describe('level 1 confidence (BR-16, BR-22)', () => {
  test('short voiced sound is never low-confidence at level 1', () => {
    expect(transcriptConfidence('آہ', { durationMs: 150 }, 1)).toBeGreaterThanOrEqual(0.6);
    expect(transcriptConfidence('آہ', { durationMs: 2000 }, 1)).toBeGreaterThanOrEqual(0.6);
    expect(transcriptConfidence('x', { durationMs: 150 }, 3)).toBeLessThan(0.6);
  });
  test('"آہ" over short audio is recognised for آ', () => {
    const r = resultFromRecording({ raw: 'آہ', stats: { durationMs: 150, avgRms: 0.05, peakRms: 0.1 }, acceptedAnswers: ['آ'], level: 1 });
    expect(r.status).toBe('recognized');
  });
});
