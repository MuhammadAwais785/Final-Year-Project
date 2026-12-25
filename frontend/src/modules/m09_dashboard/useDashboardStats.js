import { useEffect, useState } from 'react';
import { fetchReports } from '../../api/reports';
import { getGoals } from '../m01_onboarding/goalsStore';
import { getRewards } from '../m03_games/rewardStore';
import { getAttempts, getSessions } from '../m03_games/sessionStore';
import { getStressSummaries } from '../m05_vision_ai/stressStore';
import { getBreakEvents } from '../m07_intervention/breakStore';
import { computeDashboardStats } from './dashboardStats';

async function readLocal(childId) {
  const [rewards, sessions, attempts, stressSummaries, breakEvents, goals] = await Promise.all([
    getRewards(childId), getSessions(childId), getAttempts(childId),
    getStressSummaries(childId), getBreakEvents(childId), getGoals(childId),
  ]);
  return { childId, rewards, sessions, attempts, stressSummaries, breakEvents, goals: goals || [] };
}

// Local entries win when an upload appears in both sources.
function combine(local, remote = {}) {
  function merge(field, keyOf = (entry) => entry.clientId) {
    const entries = new Map();
    for (const list of [remote[field], local[field]]) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || (item.childId && item.childId !== local.childId)) continue;
        const key = keyOf(item);
        if (key) entries.set(key, item);
      }
    }
    return Array.from(entries.values());
  }
  const sessions = merge('sessions');
  const ids = new Set(sessions.map((s) => s.clientId));
  const attempts = merge('attempts', (a) => ids.has(a.sessionClientId)
    ? `${a.sessionClientId}::${a.promptId}::${a.at}` : null);
  return computeDashboardStats({
    ...local, sessions, attempts, stressSummaries: merge('stressSummaries'), breakEvents: merge('breakEvents'),
  });
}

export default function useDashboardStats(childId, offline) {
  const [snapshot, setSnapshot] = useState(null);
  const [request, setRequest] = useState(0);
  useEffect(() => {
    if (!childId) return undefined;
    let active = true;
    const show = (phase, stats) => {
      if (active) setSnapshot({ childId, phase, stats });
    };

    async function refresh() {
      let local;
      let stats;
      try {
        local = await readLocal(childId);
        if (!active) return;
        stats = combine(local);
      } catch {
        show('error');
        return;
      }
      if (offline) {
        show('offline', stats);
        return;
      }
      // A new phone may have no local history yet. Wait for the first report
      // before showing zero totals or empty sections for that profile.
      const hasHistory = stats.recentSessions.length || stats.totalStars || local.stressSummaries.length || local.breakEvents.length;
      if (hasHistory) show('refreshing', stats);
      else show('loading');
      try {
        const { data } = await fetchReports(childId);
        if (!active) return;
        if (!Array.isArray(data?.sessions) || (data.childId && data.childId !== childId)) {
          show('local', stats);
          return;
        }
        show('ready', combine(local, data));
      } catch {
        show('local', stats);
      }
    }
    refresh();
    return () => { active = false; };
  }, [childId, offline, request]);

  // Never render the last child's results while the next profile is loading.
  const current = snapshot?.childId === childId ? snapshot : null;
  return {
    phase: current?.phase || 'loading',
    stats: current?.stats,
    retry: () => {
      setSnapshot(null);
      setRequest((n) => n + 1);
    },
  };
}
