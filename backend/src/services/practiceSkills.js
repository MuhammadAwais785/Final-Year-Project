// The server is deployed independently of the mobile bundle. Only known
// activity + prompt pairs can count toward a skill. No spoken text is needed.
const prompts = require('../models/skillPrompts.json');

const areas = new Map();
for (const [skill, ids] of Object.entries(prompts)) {
  const activity = skill === 'sounds' ? 'sound_imitation' : skill === 'colours' ? 'colour_matching' : 'object_naming';
  for (const id of ids) areas.set(`${activity}/${id}`, skill);
}

function namedBySkill(sessions, attempts) {
  const games = new Map(sessions.filter((s) => s.clientId).map((s) => [s.clientId, s.activity]));
  const named = new Map();
  for (const attempt of attempts) {
    if (attempt?.status !== 'recognized') continue;
    const activity = games.get(attempt.sessionClientId);
    const skill = areas.get(`${activity}/${attempt.promptId}`);
    if (!skill) continue;
    if (!named.has(skill)) named.set(skill, new Set());
    named.get(skill).add(attempt.promptId);
  }
  return named;
}

module.exports = { namedBySkill };
