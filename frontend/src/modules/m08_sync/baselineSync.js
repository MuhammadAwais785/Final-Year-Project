import { canStartNewBaseline } from '../m01_onboarding/baseline';
import { fingerprint as keys, pendingCompletions } from './pendingSync';
import { checkActive } from './syncGuard';

// The database can return the same response properties in a different order.
function sameAnswers(left, right) {
  return left.attempts === right.attempts && left.responses?.length === right.responses?.length &&
    (left.responses || []).every((row, index) => {
      const other = right.responses[index];
      return other && Object.keys(row).every((key) => row[key] === other[key]);
    });
}

export async function syncBaselines({ childId, baselineStore, api, meta, confirm, isActive, revisions, onConflict }) {
  const history = baselineStore.loadCompletedHistory
    ? await baselineStore.loadCompletedHistory(childId)
    : [await baselineStore.loadLastCompleted(childId)].filter(Boolean);
  const draft = await baselineStore.loadInProgress(childId);
  const pending = pendingCompletions(history, meta);
  if (draft && !history.some((record) => record.baselineId === draft.baselineId) &&
    keys.inProgress(draft) !== meta.inProgressBaselineFingerprint) pending.push(draft);

  for (const record of pending) {
    const saved = (await api.saveChildBaseline(childId, record))?.data?.baseline;
    if (saved?.childId !== childId || saved.baselineId !== record.baselineId) {
      throw new Error('Baseline sync was not confirmed');
    }
    if (revisions && !['incomplete', 'complete'].includes(saved.status)) throw new Error('Invalid screening status');
    if (saved.status === 'complete' && (record === draft || !sameAnswers(record, saved))) {
      onConflict?.('baseline');
      if (baselineStore.restoreCompletedHistory) await baselineStore.restoreCompletedHistory(childId, [saved]);
      else await baselineStore.saveBaseline(saved);
      await confirm('completedBaselineFingerprint', keys.completed(saved));
    } else if (record === draft) {
      if (saved.status === 'incomplete' && !sameAnswers(record, saved) &&
          baselineStore.restoreDraft && await baselineStore.restoreDraft(childId, saved, draft)) {
        onConflict?.('baseline');
      }
      await confirm('inProgressBaselineFingerprint', keys.inProgress(saved));
    } else {
      if (saved.status === 'incomplete') throw new Error('Screening completion was not confirmed');
      await confirm('completedBaselineFingerprint', keys.completed(record));
    }
  }

  // Backfill phones that used to keep only the latest completion, as well as new installs.
  const refreshHistory = baselineStore.restoreCompletedHistory &&
    (!meta.baselineHistoryRestored || (revisions ? revisions.baseline !== meta.cloud?.baseline
      : history.length && canStartNewBaseline(history[0])));
  if (revisions && !refreshHistory) return;
  if (!api.getChildBaselines || (!refreshHistory && (history.length || draft))) return;
  const { data } = await api.getChildBaselines(childId) || {};
  if (!data && !revisions) return;
  if (!data || (revisions && !Array.isArray(data.baselines))) throw new Error('Invalid screening history');
  const records = [...(data.baselines || []), data.latestCompleted].filter((item) => item?.status === 'complete');
  const open = data.inProgress;
  if (records.some((item) => item.childId !== childId) || (open && open.childId !== childId)) {
    throw new Error('Baseline child mismatch');
  }

  // Do not mark answers made during the request as uploaded.
  const latest = await baselineStore.loadLastCompleted(childId);
  if (latest?.baselineId !== history[0]?.baselineId) return;
  checkActive(isActive);
  if (records.length && baselineStore.restoreCompletedHistory) {
    const merged = await baselineStore.restoreCompletedHistory(childId, records);
    const newest = merged[0];
    if (records.some((item) => item.baselineId === newest.baselineId)) {
      meta.completedBaselineFingerprint = keys.completed(newest);
    }
  } else if (data.latestCompleted?.status === 'complete' && !latest) {
    await baselineStore.saveBaseline(data.latestCompleted);
    meta.completedBaselineFingerprint = keys.completed(data.latestCompleted);
  }
  if (Array.isArray(data.baselines)) meta.baselineHistoryRestored = true;

  if (open?.status !== 'incomplete' || (draft && draft.baselineId !== open.baselineId)) return;
  checkActive(isActive);
  if (baselineStore.restoreDraft) {
    if (!await baselineStore.restoreDraft(childId, open, draft)) return;
  } else {
    if (draft || await baselineStore.loadInProgress(childId)) return;
    await baselineStore.saveBaseline(open);
  }
  meta.inProgressBaselineFingerprint = keys.inProgress(open);
}
