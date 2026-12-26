import React from 'react';
import { AppState, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useChildProfile } from '../src/context/ChildProfileContext';
import BaselineScreen from '../src/modules/m01_onboarding/BaselineScreen';
import { createBaseline } from '../src/modules/m01_onboarding/baseline';
import { BASELINE_CHECKLIST } from '../src/modules/m01_onboarding/baselineChecklist';
import { compareBaselines } from '../src/modules/m01_onboarding/baselineAnalysis';
import { speechChecklist } from '../src/modules/m01_onboarding/speechChecklist';
import { scoreAttempt } from '../src/modules/m01_onboarding/baselineScoring';
import { BaselineRecognizer } from '../src/modules/m01_onboarding/baselineRecognizer';
import { speechMap } from '../src/modules/m01_onboarding/speechMap';
import { saveBaseline, loadInProgress, loadLastCompleted } from '../src/modules/m01_onboarding/baselineStore';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { suggestGoals } from '../src/modules/m01_onboarding/goals';
import { nextDifficulty } from '../src/modules/m06_difficulty/nextDifficulty';
import { practiceFocus, screeningReview } from '../src/modules/m03_games/practiceFocus';
import tasks from '../../backend/src/models/speechTasks.json';

jest.mock('../src/context/ChildProfileContext', () => ({ useChildProfile: jest.fn() }));

const correct = { status: 'recognized', confidence: 0.92, heard: 'private speech', score: 90, responseMs: 400 };
const miss = { status: 'incorrect', confidence: 0.9, score: 10, responseMs: 800, heard: 'another word' };
const unclear = { ...miss, confidence: 0.2 };
const initial = () => createBaseline('child', speechChecklist('en'));
const finish = (record, outcome) => {
  const count = record.responses.length;
  for (let i = 0; i < 3 && record.responses.length === count; i++) record = scoreAttempt(record, outcome);
  return record;
};

test('the three bilingual sections share one server task contract', () => {
  for (const lang of ['en', 'ur']) {
    const list = speechChecklist(lang).tasks;
    expect(list.map((task) => task.id)).toEqual(tasks);
    expect(['naming', 'repeat', 'sound'].map((s) => list.filter((t) => t.section === s).length)).toEqual([10, 5, 5]);
    expect(list.every((t) => !!t.word[lang])).toBe(true);
  }
});

test('only confirmed answers drive scores, practice areas, focus and first-round difficulty', () => {
  let record = initial();
  for (const id of record.taskIds) {
    const outcome = id === 'cat' || id === 'sound_ma' ? miss : id === 'repeat_ball' ? unclear
      : id === 'fish' ? { status: 'skipped' } : correct;
    record = finish(record, outcome);
  }
  const map = speechMap(record);
  expect(map).toMatchObject({
    score: 89, attempted: 18, named: 16, unclear: 1, skipped: 1, practiceWords: ['cat'], practiceSounds: ['ma'],
  });
  expect(map.sections.map((s) => s.score)).toEqual([89, 100, 80]);
  expect(map.responseMs).toBe(444);
  const round = { endedAt: map.date.getTime() + 1, practiced: 6 };
  expect(screeningReview(map, [
    { ...round, activity: 'object_naming', partial: true },
    { ...round, activity: 'sound_imitation' },
  ])).toEqual({ object_naming: ['cat'] });
  expect(record.baselineScore).toBe(89);
  expect(record.responses.find((r) => r.taskId === 'repeat_ball')).toEqual({ taskId: 'repeat_ball', attempts: 3, result: 'inconclusive' });
  expect(JSON.stringify(record)).not.toMatch(/heard|private speech|another word|audio|transcript/);
  expect(practiceFocus(suggestGoals(record, 5))).toEqual({ object_naming: ['naming_animals'], sound_imitation: ['sounds'] });
  expect(nextDifficulty('child', 'sound_imitation', [], map).level).toBe(1);
  const best = tasks.reduce((state) => scoreAttempt(state, correct), initial());
  expect(nextDifficulty('child', 'sound_imitation', [], speechMap(best))).toEqual({ level: 2, unlocked: [1, 2] });
  expect(nextDifficulty('child', 'object_naming', [], speechMap(best)).level).toBe(1);
  expect(nextDifficulty('child', 'sound_imitation', [{ correct: true, level: 1 }], speechMap(best)).level).toBe(1);
  expect(compareBaselines([best, { ...best, checklistVersion: 'speech-v2-ur' }]).reason).toBe('changed');
});

test('all unclear answers yield no score and no claim about weak areas', () => {
  const record = tasks.reduce((state) => finish(state, { status: 'no_response' }), initial());
  expect(record.baselineScore).toBeNull();
  expect(speechMap(record)).toMatchObject({ unclear: 20, attempted: 0, practiceWords: [], practiceSounds: [] });
  expect(suggestGoals(record, 4)[0].target).toBe(10);
});

let tree;
let services;
let storage;
const originalState = AppState.currentState;
const find = (testID) => tree.root.findByProps({ testID });
const press = (id = 'screening-start') => act(async () => { await find(id).props.onPress(); });
const texts = () => tree.root.findAllByType(Text).map((n) => n.props.children);
const render = async (props = {}) => {
  await act(async () => { tree = create(<BaselineScreen services={services} {...props} />); });
};
beforeEach(() => {
  AppState.currentState = 'active';
  storage = {};
  AsyncStorage.getItem.mockImplementation(async (k) => storage[k] ?? null);
  AsyncStorage.setItem.mockImplementation(async (k, v) => { storage[k] = v; });
  AsyncStorage.removeItem.mockImplementation(async (k) => { delete storage[k]; });
  useChildProfile.mockReturnValue({ child: { _id: 'child', language: 'en', age: 5 } });
  services = {
    voice: { speakPrompt: jest.fn(async () => true), stopSpeaking: jest.fn(async () => {}) },
    recognizer: { recognize: jest.fn(async () => correct), cancel: jest.fn() },
    check: jest.fn(async () => 'granted'),
  };
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  AppState.currentState = originalState;
  jest.restoreAllMocks();
});

test('a parent starts each prompt, no answer is exposed, completion survives reopening', async () => {
  const onComplete = jest.fn();
  await render({ onComplete });
  expect(services.recognizer.recognize).not.toHaveBeenCalled();
  expect(texts()).not.toContain('apple');
  await press();
  expect(services.voice.speakPrompt).toHaveBeenCalledWith('What is this?', 'en', expect.any(Object));
  expect(services.voice.stopSpeaking.mock.invocationCallOrder[0]).toBeLessThan(services.recognizer.recognize.mock.invocationCallOrder[0]);
  expect(await loadInProgress('child')).toMatchObject({ responses: [{ result: 'said', clarity: 90, responseMs: 400 }] });
  for (let i = 1; i < 20; i++) await press();
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(await loadInProgress('child')).toBeNull();
  expect(await loadLastCompleted('child')).toMatchObject({ baselineScore: 100, status: 'complete' });
  expect(find('speech-map')).toBeTruthy();
  expect(JSON.stringify(storage)).not.toContain('private speech');
  await act(async () => tree.unmount());
  await render();
  expect(find('screening-sections')).toBeTruthy();
  expect(tree.root.findAllByProps({ testID: 'start-baseline' })).toHaveLength(0);
});

test('offline voice fallback lets an adult read Urdu before mic capture with Urdu alternatives', async () => {
  useChildProfile.mockReturnValue({ child: { _id: 'child', language: 'ur' } });
  services.voice.speakPrompt.mockResolvedValueOnce(false);
  await render({ language: 'en' });
  expect(texts()).toContain('یہ کیا ہے؟');
  expect(texts()).not.toContain('سیب');
  await press();
  expect(services.recognizer.recognize).not.toHaveBeenCalled();
  expect(find('screening-start').props.title).toBe('Start listening');
  await press();
  expect(services.recognizer.recognize).toHaveBeenCalledWith(expect.objectContaining({
    language: 'ur', acceptedAnswers: expect.arrayContaining(['سیب', 'seb']), screening: true,
  }));
});

test('permission and engine errors do not consume attempts, three unclear attempts advance unscored', async () => {
  services.check.mockResolvedValueOnce('phoneBlocked');
  services.recognizer.recognize.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue(unclear);
  await render();
  await press();
  expect(services.voice.speakPrompt).not.toHaveBeenCalled();
  expect(services.recognizer.recognize).not.toHaveBeenCalled();
  await press();
  expect(await loadInProgress('child')).toBeNull();
  await press();
  await press();
  await press();
  const draft = await loadInProgress('child');
  expect(draft.responses).toEqual([{ taskId: 'apple', attempts: 3, result: 'inconclusive' }]);
  expect(texts()).toContain('Task 2 of 20');
});

test('a failed write retries just the save', async () => {
  await render();
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('storage full'));
  await press();
  expect(find('screening-start').props.title).toBe('Retry saving');
  await press();
  expect(services.recognizer.recognize).toHaveBeenCalledTimes(1);
  expect((await loadInProgress('child')).responses).toHaveLength(1);
});

test.each(['pause', 'consent', 'background'])('late speech is discarded on %s', async (reason) => {
  let finishCapture;
  let background;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, handler) => {
    background = handler;
    return { remove: jest.fn() };
  });
  services.recognizer.recognize.mockImplementation(({ onPhase }) => {
    onPhase('listening');
    return new Promise((resolve) => { finishCapture = resolve; });
  });
  await render();
  await act(async () => { find('screening-start').props.onPress(); find('screening-start').props.onPress(); });
  expect(find('screening-listening')).toBeTruthy();
  expect(services.recognizer.recognize).toHaveBeenCalledTimes(1);
  if (reason === 'pause') await press('pause-capture');
  if (reason === 'consent') await act(async () => { await saveConsent('child', { audioLocalAllowed: false }); });
  if (reason === 'background') await act(async () => { background('background'); });
  expect(services.recognizer.cancel).toHaveBeenCalledTimes(1);
  await act(async () => finishCapture(correct));
  expect(await loadInProgress('child')).toBeNull();
});

test('cancellation returns immediately even if a native voice never finishes', async () => {
  services.voice.speakPrompt.mockImplementation(() => new Promise(() => {}));
  const capture = new BaselineRecognizer(services);
  const answer = capture.ask({
    childId: 'child', task: speechChecklist('en').tasks[0], language: 'en', onPhase: jest.fn(),
  });
  await Promise.resolve();
  capture.cancel();
  await expect(answer).resolves.toBeNull();
  expect(services.voice.stopSpeaking).toHaveBeenCalledTimes(1);
  expect(services.recognizer.recognize).not.toHaveBeenCalled();
});

test('a pre-upgrade draft retains the parent checklist and saved answers', async () => {
  const old = createBaseline('child', BASELINE_CHECKLIST);
  await saveBaseline({ ...old, responses: [{ taskId: 'apple', attempts: 1, result: 'said' }] });
  await render();
  expect(find('said')).toBeTruthy();
  expect(texts()).toContain('Task 2 of 10');
  expect(services.recognizer.recognize).not.toHaveBeenCalled();
});
