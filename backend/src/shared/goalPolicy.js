// Dependency-free. Metro bundles only this shared directory, never server configuration.
const DAY_MS = 86400000;
const PLAN = Object.freeze({ weeks: 4, frequency: 3, maxWeeks: 12, titleLimit: 48, masteryRounds: 2 });
const limits = Object.freeze({ MAX: 5, WORDS_MIN: 1, WORDS_MAX: 26, MINUTES_MIN: 5, MINUTES_MAX: 30 });
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const types = Object.freeze({ WEEKLY_WORDS: 'weekly_words', DAILY_MINUTES: 'daily_minutes', SKILL: 'skill' });
const allowed = new Set(['id', 'type', 'target', 'skill', 'plan']);
const fields = new Set(['start', 'offset', 'weeks', 'frequency', 'title', 'reviewed', 'closedAt']);
const validText = (text, max) => typeof text === 'string' && text.length > 0 && text.length <= max &&
  text.trim() === text && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(text);

// Preserve the family's local dates even if a report is generated on a server in another timezone.
function dayNumber(ms, offset) {
  return Math.floor((ms + offset * 60000) / DAY_MS);
}

function deadline(plan) {
  return (dayNumber(plan.start, plan.offset) + plan.weeks * 7) * DAY_MS - plan.offset * 60000;
}

// Inclusive local end date for the dashboard and exports, independent of server timezone.
function planEndDate(plan) {
  const end = Math.min(plan.closedAt ?? Infinity, deadline(plan) - 1);
  const date = new Date(end + plan.offset * 60000);
  return [date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear()].join('/');
}

function scheduleError(goal, catalog) {
  const plan = goal.plan;
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) || Object.keys(plan).some((key) => !fields.has(key))) return 'schedule';
  if (!inRange(plan.start, 1, 4102444800000) || !inRange(plan.offset, -840, 840) ||
      !inRange(plan.weeks, 1, PLAN.maxWeeks) || !inRange(plan.frequency, 1, 7)) return 'schedule';
  if (plan.closedAt !== undefined && !inRange(plan.closedAt, plan.start, 4102444800000)) return 'schedule';
  if (plan.reviewed !== undefined && !validText(plan.reviewed, 128)) return 'schedule';
  if (plan.title !== undefined && (goal.type !== 'skill' || !validText(plan.title, PLAN.titleLimit))) return 'custom_name';
  if (goal.type === 'skill' && !inRange(goal.target, 1, skillLimit(catalog, goal.skill))) return 'skill_target';
  return null;
}

// A goal must be reachable before the child unlocks another level. Each
// basic set has six objects, five animals, five foods, ten colours and at least five sounds.
const singleLevelLimits = { naming_objects: 6, naming_animals: 5, naming_food: 5, colours: 10, sounds: 5 };
function skillLimit(catalog, skill) {
  const available = catalog[skill]?.length || 0;
  return Math.min(available, singleLevelLimits[skill] ?? available);
}

function activityOf(skill) {
  if (skill === 'sounds') return 'sound_imitation';
  return skill === 'colours' ? 'colour_matching' : 'object_naming';
}

function goalError(goal, catalog, scheduled) {
  if (!goal || typeof goal !== 'object' || Array.isArray(goal) || !validText(goal.id, 128) ||
      Object.keys(goal).some((key) => !allowed.has(key))) return 'bad_type';
  const { type, target, skill } = goal;
  if (type === types.SKILL) {
    if (typeof skill !== 'string' || !Object.prototype.hasOwnProperty.call(catalog, skill) || (!scheduled && target != null)) return 'bad_skill';
  } else if (skill != null) return 'bad_type';
  else if (type === types.WEEKLY_WORDS) {
    // Old apps allowed up to 50 answers before the move to distinct words.
    if (!inRange(target, limits.WORDS_MIN, scheduled ? limits.WORDS_MAX : 50)) return 'words_range';
  } else if (type === types.DAILY_MINUTES) {
    if (!inRange(target, limits.MINUTES_MIN, limits.MINUTES_MAX)) return 'minutes_range';
  } else return 'bad_type';
  return scheduled ? scheduleError(goal, catalog) : null;
}

function hasSetupGoals(goals) {
  return Object.values(types).every((type) => goals.some((goal) => goal?.type === type));
}

// The editor, offline store and API accept the same shapes. A list with any
// schedule must have a schedule on every goal and include all three types.
function validatePlan(goals, catalog) {
  if (!Array.isArray(goals)) return { valid: false, errors: [{ index: null, code: 'bad_type' }] };
  const errors = [];
  if (goals.length > limits.MAX) errors.push({ index: null, code: 'too_many' });
  const scheduled = goals.some((goal) => goal?.plan !== undefined);
  const ids = new Set();
  const seen = new Set();
  goals.forEach((goal, index) => {
    const code = goalError(goal, catalog, scheduled);
    if (code) {
      errors.push({ index, code });
      return;
    }
    const key = goal.skill || goal.type;
    if (ids.has(goal.id) || seen.has(key)) errors.push({ index, code: 'duplicate' });
    ids.add(goal.id);
    seen.add(key);
  });
  if (scheduled && !errors.length && !hasSetupGoals(goals)) errors.push({ index: null, code: 'needed' });
  return { valid: !errors.length, errors };
}

module.exports = { DAY_MS, PLAN, types, limits, dayNumber, deadline, planEndDate, validatePlan, hasSetupGoals, skillLimit, activityOf };
