import { soundKey, scoreImitation } from '../src/modules/m04_speech_ai/ClarityScorer';
import { evaluateTranscript, transcriptConfidence } from '../src/modules/m04_speech_ai/speechResult';
import { SOUND_IMITATION } from '../src/modules/m03_games/soundContent';

const passes = (heard, target, level) => scoreImitation(heard, target, level).score >= (level === 1 ? 40 : 50);

describe('soundKey (BR-16)', () => {
  test('folds spellings to one sound', () => {
    expect(soundKey('ma-ma')).toBe(soundKey('mama'));
    expect(soundKey('Oh.')).toBe(soundKey('oo'));
    expect(soundKey('پا')).not.toBe(soundKey('باہ')); // p and b are different sounds (BR-16)
    expect(soundKey('papa')).not.toBe(soundKey('baba'));
    expect(soundKey('bbaa')).toBe('ba');
    expect(soundKey('baba')).toBe('baba');
  });
});

describe('scoreImitation by sound, levels 1-2', () => {
  test.each([
    ['او', 'آو', 1], ['او', 'ہو', 1], ['آ', 'آہ', 1], ['ما', 'مہ', 1],
    ['oo', 'Oh.', 1], ['ee', 'E.', 1], ['aa', 'Ah.', 1], ['pa', 'Pa', 1],
    ['ma-ma', 'mama', 2], ['ba-ba', 'Baba', 2],
  ])('%s heard as %s passes', (target, heard, level) => {
    expect(passes(heard, [target], level)).toBe(true);
  });

  test.each([
    ['آ', 'ای'], ['آ', 'او'], ['ee', 'Oh'], ['ma', 'Na'],
  ])('%s heard as %s does not pass level 1', (target, heard) => {
    expect(passes(heard, [target], 1)).toBe(false);
  });

  test('no two items of one level share a sound key', () => {
    const collisions = [];
    [1, 2].forEach((level) => ['en', 'ur'].forEach((lang) => {
      const seen = {};
      SOUND_IMITATION.items.filter((i) => i.level === level).forEach((i) => {
        const k = soundKey(i[lang].word);
        if (seen[k]) collisions.push(`${level}/${lang}: ${seen[k]} = ${i.id}`);
        seen[k] = i.id;
      });
    }));
    expect(collisions).toEqual([]);
  });
});

describe('level 1 confidence (BR-16, BR-22)', () => {
  test('a short level-1 sound is confident only when the voice is clearly loud', () => {
    expect(transcriptConfidence('آہ', { durationMs: 150, avgRms: 0.06 }, 1)).toBeGreaterThanOrEqual(0.6);
    expect(transcriptConfidence('آہ', { durationMs: 150, avgRms: 0.02 }, 1)).toBeLessThan(0.6);
    expect(transcriptConfidence('آہ', { durationMs: 2000 }, 1)).toBeGreaterThanOrEqual(0.6);
    expect(transcriptConfidence('x', { durationMs: 150 }, 3)).toBeLessThan(0.6);
  });
  test('"آہ" over short audio is recognised for آ', () => {
    const r = evaluateTranscript({ heard: 'آہ', audioStats: { durationMs: 150, avgRms: 0.05, peakRms: 0.1 }, acceptedAnswers: ['آ'], level: 1 });
    expect(r.status).toBe('recognized');
  });
});
