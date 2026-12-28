import { sameGoals } from '../m01_onboarding/goalPlan';
import { DEFAULT_AVATAR } from '../m02_avatar/avatarStore';
import { fingerprint as keys } from './pendingSync';
import { checkActive } from './syncGuard';

// Treat a saved weekly plan as one unit. A newer cloud edit wins only when
// both sides diverged from the last confirmed value. Never use device clocks.
export async function syncGoals({ childId, goalsStore, api, meta, confirm, revisions, onConflict, isActive }) {
  const local = await goalsStore.getGoals(childId, { strict: true });
  const base = meta.goalsFingerprint;
  const dirty = Array.isArray(local) && keys.goals(local) !== base;
  const changed = revisions && revisions.goals !== meta.cloud?.goals;
  if (changed || (!local && !revisions)) {
    const data = (await api.getChildGoals(childId))?.data;
    const remote = data?.goals;
    if (!Array.isArray(remote)) throw new Error('Invalid cloud goals');
    if (Array.isArray(data.history)) await goalsStore.rememberGoals?.(childId, data.history, isActive);
    const remoteChanged = base ? !sameGoals(JSON.parse(base), remote) : remote.length > 0;
    if ((remoteChanged || (!local && remote.length)) && !sameGoals(remote, local)) {
      checkActive(isActive);
      await goalsStore.saveGoals(childId, remote, { expected: local ?? null });
      if (dirty) onConflict?.('goals');
      meta.goalsFingerprint = keys.goals(remote);
      return;
    }
    if (sameGoals(remote, local) && local) {
      meta.goalsFingerprint = keys.goals(local);
      return;
    }
  }
  if (!dirty) return;
  const saved = (await api.saveChildGoals(childId, local, ...(revisions ? [revisions.goals] : [])))?.data?.goals;
  if (!sameGoals(local, saved)) throw new Error('Goal sync was not confirmed');
  await confirm('goalsFingerprint', keys.goals(local));
}

export async function syncAvatar({ childId, avatarStore, api, meta, confirm, isActive, revisions, onConflict }) {
  if (!avatarStore?.loadSavedAvatar || !api.getChildAvatar || !api.saveChildAvatar) return;
  const local = await avatarStore.loadSavedAvatar(childId);
  const base = meta.avatarFingerprint;
  const dirty = local && keys.avatar(local) !== base;
  const changed = revisions && revisions.profile !== meta.cloud?.profile;
  if (changed || (!local && !base)) {
    const { data } = await api.getChildAvatar(childId);
    if (data?.childId && data.childId !== childId) throw new Error('Avatar child mismatch');
    const remote = data?.avatar;
    if (!remote && revisions) throw new Error('Missing cloud avatar');
    if (remote) {
      const value = keys.avatar(remote);
      if (!dirty || value !== (base ?? keys.avatar(DEFAULT_AVATAR)) || value === keys.avatar(local)) {
        if (!local ? value !== keys.avatar(DEFAULT_AVATAR) : value !== keys.avatar(local)) {
          checkActive(isActive);
          await avatarStore.saveAvatar(childId, remote, { expected: local ?? null, isActive });
          if (dirty) onConflict?.('avatar');
        }
        meta.avatarFingerprint = value;
        return;
      }
    }
  }
  if (!dirty) return;
  const saved = (await api.saveChildAvatar(childId, local, ...(revisions ? [revisions.profile] : [])))?.data;
  // A legacy name-only change can preserve the outfit chosen on another phone.
  const preserved = local.appearance === undefined && saved?.avatar?.appearance !== undefined;
  const echoed = preserved ? { ...saved.avatar, appearance: undefined } : saved?.avatar;
  if (!echoed || saved.childId !== childId || keys.avatar(echoed) !== keys.avatar(local)) {
    throw new Error('Avatar sync was not confirmed');
  }
  if (preserved) await avatarStore.saveAvatar(childId, saved.avatar, { expected: local, isActive });
  await confirm('avatarFingerprint', keys.avatar(saved.avatar));
}
