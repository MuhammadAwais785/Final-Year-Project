import { OBJECT_NAMING, objectItemIds } from '../src/modules/m03_games/objectNamingContent';
import { COLOUR_MATCHING } from '../src/modules/m03_games/colourContent';
import { SOUND_IMITATION } from '../src/modules/m03_games/soundContent';
import { goalCatalog, evaluateGoalsProgress } from '../src/modules/m01_onboarding/goalRules';
import { practiceFocus, prioritisePictures } from '../src/modules/m03_games/practiceFocus';
import { pickPrompts } from '../src/modules/m03_games/round';
import { computeDashboardStats } from '../src/modules/m09_dashboard/dashboardStats';
import { buildWeeklyReport } from '../src/modules/m10_reports/weeklyReport';
import serverPrompts from '../../backend/src/models/skillPrompts';

const animals = ['cat', 'dog', 'fish', 'duck', 'bird'];
const pictures = objectItemIds();
const colours = COLOUR_MATCHING.items.map((item) => item.id);
const skill = (name) => ({ id: name, type: 'skill', skill: name });
const goals = [skill('naming_animals'), skill('colours'), { id: 'time', type: 'daily_minutes', target: 10 }];
const order = (ids, size) => prioritisePictures(ids, ['naming_animals'], size);

test('a missing plan keeps all games available and saved topics identify only the relevant games', () => {
  expect(practiceFocus(null)).toEqual({});
  expect(practiceFocus(goals)).toEqual({ object_naming: ['naming_animals'], colour_matching: ['colours'] });
  expect(practiceFocus([skill('missing')])).toEqual({});
});

test('a normal round gives the chosen topic four spots, respects the last prompt and does not repeat a picture', () => {
  const picked = pickPrompts(pictures, 6, () => 0.999, 'cat', order);
  expect(picked[0]).not.toBe('cat');
  expect(new Set(picked).size).toBe(6);
  expect(picked.filter((id) => animals.includes(id))).toHaveLength(4);
  const pair = prioritisePictures(pictures, ['naming_animals', 'naming_food'], 6).slice(0, 4);
  expect(pair.filter((id) => animals.includes(id))).toHaveLength(2);
  expect(pair.filter((id) => serverPrompts.naming_food.includes(id))).toHaveLength(2);
  expect(pickPrompts(['ball', 'dog'], 3, () => 0, 'dog', order)).toEqual(['ball', 'dog', 'ball']);
});

test.each([[2, 3], [2, 5], [3, 4], [3, 7]])('level %i, age %i keeps focus within the selected set', (level, age) => {
  const eligible = objectItemIds(level, age);
  const picked = pickPrompts(eligible, 6, () => 0.999, undefined, order);
  expect(picked.every((id) => eligible.includes(id))).toBe(true);
  expect(new Set(picked).size).toBe(6);
  expect(picked.filter((id) => serverPrompts.naming_animals.includes(id))).toHaveLength(4);
});

test('the separately deployed server and phone recognise the same complete picture, colour and sound sets', () => {
  const sessions = [{ clientId: 'p', activity: 'object_naming' }, { clientId: 'c', activity: 'colour_matching' },
    { clientId: 's', activity: 'sound_imitation' }];
  const allPictures = OBJECT_NAMING.items.map((item) => item.id);
  const sounds = SOUND_IMITATION.items.map((item) => item.id);
  const attempts = [...allPictures, ...colours, ...sounds, 'unknown'].flatMap((promptId) =>
    ['c', 'p', 's'].map((sessionClientId) => ({ promptId, sessionClientId, status: 'recognized', score: 90 })));
  const now = Date.now();
  const progress = evaluateGoalsProgress({
    now,
    goals: Object.keys(goalCatalog).map(skill),
    sessions: sessions.map((session) => ({ ...session, endedAt: now })),
    attempts,
  });
  expect(Object.keys(goalCatalog).sort()).toEqual(Object.keys(serverPrompts).sort());
  expect(new Set(Object.values(serverPrompts).flat())).toEqual(new Set([...allPictures, ...colours, ...sounds]));
  expect(progress).toHaveLength(Object.keys(serverPrompts).length);
  for (const { goal, current } of progress) {
    const ids = serverPrompts[goal.skill];
    expect(new Set(goalCatalog[goal.skill])).toEqual(new Set(ids));
    expect(current).toBe(ids.length);
  }
});

test('seven-day skill totals ignore other games, old sessions, wrong answers, retries and duplicate words', () => {
  const now = new Date(2026, 11, 2, 12).getTime();
  const sessions = [
    { clientId: 'am', activity: 'object_naming', startedAt: now - 3600000, endedAt: now - 3300000 },
    { clientId: 'pm', activity: 'colour_matching', startedAt: now - 299999, endedAt: now },
    { clientId: 'old', activity: 'object_naming', endedAt: now - 9 * 86400000 },
    { clientId: 'sound', activity: 'sound_imitation', endedAt: now },
  ];
  const attempts = [
    ['am', 'cat'], ['am', 'cat'], ['am', 'dog'], ['am', 'ball'], ['am', 'bird', 'incorrect'],
    ['pm', 'blue'], ['pm', 'blue'], ['pm', 'cat'], ['old', 'bird'], ['other', 'duck'], ['sound', 'fish'],
  ].map(([sessionClientId, promptId, status = 'recognized']) => ({ sessionClientId, promptId, status, score: status === 'recognized' ? 90 : 0 }));
  const data = { now, goals, sessions, attempts };
  const { goalProgress } = computeDashboardStats(data);
  expect(goalProgress[0]).toMatchObject({ current: 2, target: null, percent: null });
  expect(goalProgress[1]).toMatchObject({ current: 1, target: null, percent: null });
  expect(goalProgress[2]).toMatchObject({ current: 9, target: 10, percent: 90 });
  expect(buildWeeklyReport({ ...data, periodDays: 30 }).goalProgress).toEqual(goalProgress);
  expect(computeDashboardStats({ ...data, attempts: [] }).goalProgress[0].current).toBe(0);
  sessions[1].startedAt -= 1;
  expect(computeDashboardStats(data).goalProgress[2].percent).toBe(100);
});
