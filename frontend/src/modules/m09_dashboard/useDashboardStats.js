import { useEffect, useMemo, useState } from 'react';
import { readSyncHistory, subscribeProgress } from '../m08_sync/syncHistory';
import { fetchReports } from '../../api/reports';
import { attemptKey } from '../../../../backend/src/shared/practiceHistory';
import { subscribeConsent } from '../m01_onboarding/consentStore';
import { getGoals, pastGoals } from '../m01_onboarding/goalsStore';
import useBaselineHistory from '../m01_onboarding/useBaselineHistory';
import { getColourMatches } from '../m03_games/colourMatchStore';
import { getPlayRewards } from '../m03_games/playRewardStore';
import { getRewards } from '../m03_games/rewardStore';
import { getPracticeHistory } from '../m03_games/sessionStore';
import { getStressSummaries } from '../m05_vision_ai/stressStore';
import { getBreakEvents } from '../m07_intervention/breakStore';
import { computeDashboardStats } from './dashboardStats';
import { mergeAttention, readAttention } from './attentionStats';

async function readLocal(childId, includeDetails) {
  const [rewards, history, stressSummaries, breakEvents, goals, colourMatches, playRewards, attention, previousGoals, sync] = await Promise.all([
    getRewards(childId), getPracticeHistory(childId),
    includeDetails ? getStressSummaries(childId) : [], includeDetails ? getBreakEvents(childId) : [], getGoals(childId),
    includeDetails ? getColourMatches(childId).catch(() => ({ unavailable: true })) : null,
    getPlayRewards(childId).catch(() => null),
    includeDetails ? readAttention(childId).catch(() => ({ failed: true })) : null,
    includeDetails ? pastGoals(childId).catch(() => null) : [],
    includeDetails ? readSyncHistory(childId).catch(() => null) : null,
  ]);
  return { childId, rewards, ...history, playRewards, stressSummaries, breakEvents, colourMatches, goals: goals || [],
    attention, previousGoals: previousGoals || [], goalHistoryUnavailable: previousGoals === null, lastSync: sync?.lastSuccess };
}

// Local entries win when an upload appears in both sources.
function combine(local, remote = {}) {
  const pending = new Set(local.sessions.filter((s) => s.synced === false).map((s) => s.clientId));
  function merge(field, keyOf = (entry) => entry.clientId) {
    const entries = new Map();
    for (const list of [remote[field], local[field]]) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || (item.childId && item.childId !== local.childId)) continue;
        if (field === 'attempts' && list === remote.attempts && pending.has(item.sessionClientId)) continue;
        const key = keyOf(item);
        if (!key) continue;
        const cloud = entries.get(key);
        if (field === 'breakEvents' && cloud && list === local.breakEvents && !item.localOnly) {
          entries.set(key, { ...item, ...cloud, acknowledgedAt: cloud.acknowledgedAt || item.acknowledgedAt });
        } else {
          entries.set(key, item);
        }
      }
    }
    return Array.from(entries.values());
  }
  const sessions = merge('sessions');
  const ids = new Set(sessions.map((s) => s.clientId));
  const attempts = merge('attempts', (a) => ids.has(a.sessionClientId) ? attemptKey(a) : null);
  return {
    ...local, sessions, attempts,
    playRewards: (local.playRewards || Array.isArray(remote.playRewards)) ? merge('playRewards') : null,
    playHistoryUnavailable: local.playRewards === null,
    attention: mergeAttention(local.childId, local.attention, remote.attentionSummaries),
    stressSummaries: local.attention?.moodAllowed ? merge('stressSummaries') : [],
    breakEvents: merge('breakEvents'),
  };
}

// Period changes reuse the same child-specific records. Only the dashboard needs stress and break history.
export function useProgressRecords(childId, offline, includeDetails = false) {
  const [snapshot, setSnapshot] = useState(null);
  const [request, setRequest] = useState(0);
  useEffect(() => {
    if (!childId) return undefined;
    let active = true;
    const show = (phase, records) => {
      if (active) setSnapshot({ childId, phase, records, refreshedAt: phase === 'ready' ? Date.now() : null });
    };

    async function refresh() {
      let local;
      let records;
      try {
        local = await readLocal(childId, includeDetails);
        if (!active) return;
        records = combine(local);
      } catch {
        show('error');
        return;
      }
      if (offline) {
        show('offline', records);
        return;
      }
      // A new phone may have no local history yet. Wait for the first report
      // before showing zero totals or empty sections for that profile.
      const hasHistory = records.sessions.length || records.reportArchive?.length || records.playRewards?.length ||
        records.rewards?.totalStars || records.attention?.rows?.length ||
        local.stressSummaries.length || local.breakEvents.length;
      if (hasHistory) show('refreshing', records);
      else show('loading');
      try {
        const { data } = includeDetails ? await fetchReports(childId, {
          attention: local.attention?.mode === 'sync', insights: local.attention?.moodAllowed === true,
        }) : await fetchReports(childId);
        if (!active) return;
        if (!Array.isArray(data?.sessions) || (data.childId && data.childId !== childId)) {
          show('local', records);
          return;
        }
        show('ready', combine(local, data));
      } catch {
        show('local', records);
      }
    }
    // A consent change can arrive from another phone during a report fetch.
    // Invalidate the old response immediately, before the next render.
    const unsubscribe = includeDetails ? subscribeConsent(childId, () => {
      active = false;
      setSnapshot(null);
      setRequest((n) => n + 1);
    }) : null;
    const unsubscribeProgress = subscribeProgress(childId, () => {
      if (!active) return;
      active = false;
      setRequest((n) => n + 1);
    });
    refresh();
    return () => {
      unsubscribeProgress();
      active = false;
      unsubscribe?.();
    };
  }, [childId, offline, request, includeDetails]);

  // Never render the last child's results while the next profile is loading.
  const current = snapshot?.childId === childId ? snapshot : null;
  return {
    phase: current?.phase || 'loading',
    records: current?.records,
    refreshedAt: current?.refreshedAt,
    retry: () => {
      setSnapshot(null);
      setRequest((n) => n + 1);
    },
  };
}

export default function useDashboardStats(childId, offline, age) {
  const { records, phase, retry, refreshedAt } = useProgressRecords(childId, offline, true);
  const baseline = useBaselineHistory(childId);
  const stats = useMemo(() => records ? computeDashboardStats({ ...records, age }) : null, [records, age]);
  return { phase, retry, stats, baseline, attention: records?.attention, lastSync: records?.lastSync, refreshedAt };
}
