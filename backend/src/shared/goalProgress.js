const { DAY_MS, PLAN, dayNumber, deadline, activityOf } = require('./goalPolicy');
const { sessionDurationMs } = require('./practiceHistory');
const { neededSupport, isScoredMatch, PROGRESS_HISTORY_VERSION } = require('./speechScoring');

// A spoken word and its picture share one vocabulary entry. Short sounds
// can meet a sound skill target, but do not add words to the vocabulary.
function wordId(id, skill) {
  if (skill === 'sounds' && !id.startsWith('word_')) return null;
  return id.replace(/^word_/, '');
}

function createProgressTracker(catalog) {
  const activities = new Set(Object.keys(catalog).map(activityOf));
  const skills = new Map();
  for (const [skill, ids] of Object.entries(catalog)) {
    for (const id of ids) skills.set(`${activityOf(skill)}/${id}`, skill);
  }

  // Only completed rounds count. Collapse local + synced copies and repeated attempts
  // before applying the goal-specific windows. Unknown prompts never earn credit.
  function roundsFrom(sessions, attempts, now, earlier = [], childId) {
    const rounds = new Map();
    for (const s of sessions) {
      if (!s?.clientId || (childId && s.childId !== childId) || s.partial || s.practiced === 0 || !activities.has(s.activity) ||
          !Number.isFinite(s.endedAt) || s.endedAt > now || rounds.has(s.clientId)) continue;
      const duration = sessionDurationMs(s);
      rounds.set(s.clientId, { id: s.clientId, activity: s.activity, at: s.endedAt, duration, answers: new Map() });
    }
    for (const a of attempts) {
      const round = rounds.get(a?.sessionClientId);
      if (!round) continue;
      const id = a.promptId;
      const skill = skills.get(`${round.activity}/${id}`);
      if (!skill) continue;
      const answer = round.answers.get(id) || { skill, correct: false, neededHelp: false };
      // Weekly vocabulary accepts a scored retry or hint. A skill goal needs
      // an unaided round. Repeating a target never adds a second round.
      if (isScoredMatch(a)) answer.correct = true;
      if (neededSupport(a)) answer.neededHelp = true;
      round.answers.set(id, answer);
    }
    // Allow verified archived answers to fill a totals-only report. The
    // current attempts take precedence whenever the report includes them.
    for (const saved of earlier) {
      if (!Array.isArray(saved)) continue;
      const [id, at, duration, activity, outcomes, version] = saved;
      const current = rounds.get(id);
      if (!id || !Number.isFinite(at) || at > now || !activities.has(activity) ||
          !Number.isFinite(duration) || duration < 0 || !Array.isArray(outcomes)) continue;
      if (current && (current.answers.size || current.activity !== activity || current.at !== at)) continue;
      const answers = new Map();
      // Old compact records cannot distinguish a parent acceptance from
      // a scored match. Keep the practice time and frequency until restore.
      const verified = version === PROGRESS_HISTORY_VERSION;
      for (const entry of outcomes) {
        if (!Array.isArray(entry)) continue;
        const [prompt, result] = entry;
        const skill = skills.get(`${activity}/${prompt}`);
        if (skill) answers.set(prompt, {
          skill, correct: verified && (result === 1 || result === 2), neededHelp: result !== 2
        });
      }
      if (current) current.answers = answers;
      else rounds.set(id, { id, at, duration, activity, answers });
    }
    return Array.from(rounds.values());
  }

  function compact(sessions, attempts) {
    return roundsFrom(sessions, attempts, Infinity).map(({ id, at, duration, activity, answers }) => [
      id, at, duration, activity, Array.from(answers, ([prompt, answer]) => [
        prompt, answer.correct ? (answer.neededHelp ? 1 : 2) : 0,
      ]), PROGRESS_HISTORY_VERSION,
    ]);
  }

  function evaluate({ goals = [], sessions, weeklySessions, periodSessions, attempts = [], earlier = [], childId,
    now = Date.now(), tzOffsetMinutes = -new Date(now).getTimezoneOffset(), todayMinutes }) {
    if (!goals.length) return [];
    const rounds = roundsFrom(sessions || weeklySessions || periodSessions || [], attempts, now, earlier, childId);
    return goals.map((goal) => measure(goal, rounds, now, tzOffsetMinutes, todayMinutes));
  }
  // Independent vocabulary in each completed round, for dashboard and
  // period comparisons. This is not the two-round skill mastery target.
  function vocabularyByRound(sessions, attempts, now) {
    const result = new Map();
    for (const round of roundsFrom(sessions, attempts, now)) {
      const words = [];
      for (const [id, answer] of round.answers) {
        const word = wordId(id, answer.skill);
        if (word && answer.correct && !answer.neededHelp) words.push(word);
      }
      if (words.length) result.set(round.id, words);
    }
    return result;
  }
  // Use the same scoring and schedule as the progress bars. Completion is
  // monotonic inside a plan, so locate its first qualifying round by date.
  function badges(goals, history, now, offset = -new Date(now).getTimezoneOffset()) {
    const rounds = [];
    for (const row of history) {
      if (row.partial || !row.practiced || !activities.has(row.activity)) continue;
      const answers = new Map();
      for (const item of row.outcomes || []) {
        const skill = skills.get(`${row.activity}/${item.id}`);
        if (skill) answers.set(item.id, { skill, correct: item.matched > 0, neededHelp: item.supported });
      }
      rounds.push({ at: row.endedAt, duration: sessionDurationMs(row), answers });
    }
    // The active plan takes precedence over an older snapshot of the same schedule.
    const plans = new Map(goals.map((goal) => [JSON.stringify([goal.id, goal.plan?.start]), goal]));
    const awarded = [];
    for (const goal of plans.values()) {
      if (!goal.target) continue;
      const { plan } = goal;
      const until = Math.min(now, plan?.closedAt ?? Infinity, plan ? deadline(plan) - 1 : Infinity);
      const from = plan?.start ?? (goal.type === 'daily_minutes'
        ? dayNumber(now, offset) * DAY_MS - offset * 60000 : now - 7 * DAY_MS);
      const eligible = rounds.filter((row) => row.at >= from && row.at <= until);
      if (!eligible.length) continue;
      const active = plan?.closedAt ? { ...goal, plan: { ...plan, closedAt: undefined } } : goal;
      function reached(index) {
        const result = measure(active, eligible, eligible[index].at, offset);
        return plan ? result.status === 'completed' : result.percent === 100;
      }
      let low = 0;
      let high = eligible.length - 1;
      if (!reached(high)) continue;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (reached(mid)) high = mid;
        else low = mid + 1;
      }
      const key = JSON.stringify([goal.id, plan?.start ?? from]);
      awarded.push({ key, goal, at: eligible[low].at });
    }
    return awarded.sort((a, b) => b.at - a.at);
  }
  return { evaluate, compact, vocabularyByRound, badges };
}

function summarizeWeek() {
  return { words: new Set(), sessions: 0, durations: new Map() };
}

function measure(goal, rounds, now, offset, todayMinutes) {
  const { plan, type, skill } = goal;
  const daily = type === 'daily_minutes';
  const topic = type === 'skill';
  const zone = plan?.offset ?? offset;
  const due = plan ? deadline(plan) : Infinity;
  const until = Math.min(now, plan?.closedAt ?? Infinity, due - 1);
  const start = plan?.start ?? (now - 7 * DAY_MS);
  const today = dayNumber(until, zone);
  const firstDay = dayNumber(start, zone);
  const weekIndex = plan ? Math.max(0, Math.floor((today - firstDay) / 7)) : 0;
  const weeks = Array.from({ length: plan?.weeks || 1 }, summarizeWeek);
  const independent = new Map();
  for (const round of rounds) {
    if (round.at < start || round.at > until) continue;
    const day = dayNumber(round.at, zone);
    const week = weeks[plan ? Math.floor((day - firstDay) / 7) : 0];
    if (daily) {
      const midnight = day * DAY_MS - zone * 60000;
      const ms = Math.min(round.duration, round.at - Math.max(midnight, start));
      week.durations.set(day, (week.durations.get(day) || 0) + ms);
      continue;
    }
    let practised = false;
    for (const [id, answer] of round.answers) {
      if (topic && answer.skill !== skill) continue;
      const targetId = topic ? id : wordId(id, answer.skill);
      if (!targetId) continue;
      practised = true;
      if (answer.correct) week.words.add(targetId);
      if (topic && answer.correct && !answer.neededHelp) independent.set(id, (independent.get(id) || 0) + 1);
    }
    if (practised) week.sessions++;
  }

  const week = weeks[weekIndex];
  const target = goal.target ?? null;
  const mastered = Array.from(independent.values()).filter((n) => n >= PLAN.masteryRounds).length;
  const minutes = Math.floor((week.durations.get(today) || 0) / 60000);
  const current = daily ? (!plan && todayMinutes != null ? todayMinutes : minutes)
    : topic && plan ? mastered : week.words.size;
  const percent = target ? Math.min(100, Math.floor(current * 100 / target)) : null;
  const item = { goal, current, target, percent };
  if (!plan) return item;

  const frequency = (w) => daily
    ? Array.from(w.durations.values()).filter((ms) => ms >= target * 60000).length : w.sessions;
  const met = weeks.map((w) => frequency(w) >= plan.frequency &&
    (type !== 'weekly_words' || w.words.size >= target));
  const weeksMet = met.filter(Boolean).length;
  const missedWeek = met.slice(0, weekIndex).includes(false);
  const achieved = weeksMet === plan.weeks && (!topic || mastered >= target);
  const status = plan.closedAt ? 'closed' : achieved ? 'completed' : now >= due ? 'expired' : 'active';
  return { ...item, status, week: weekIndex + 1, weeksMet, missedWeek, frequencyMet: frequency(week), due };
}

module.exports = { createProgressTracker, wordId };
