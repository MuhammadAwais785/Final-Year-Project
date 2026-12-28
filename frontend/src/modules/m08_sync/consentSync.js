import { attentionMode } from '../../../../backend/src/shared/attentionPolicy';
import { getChildConsent, saveChildConsent } from '../../api/profiles';
import * as defaultConsentStore from '../m01_onboarding/consentStore';
import { fingerprint as keys, readSyncMeta, writeSyncMeta } from './pendingSync';
import { guardedApi, checkActive } from './syncGuard';

const confirmsChoices = (record, saved) => saved?.childId === record.childId &&
  saved.version === record.version && saved.audioLocalAllowed === record.audioLocalAllowed &&
  saved.cameraAllowed === record.cameraAllowed && saved.derivedSyncAllowed === record.derivedSyncAllowed &&
  attentionMode(saved) === attentionMode(record);

// Reconcile choices before sending any camera-derived data. A response to a retried
// version can contain an earlier save from a different phone.
export async function syncChildConsent(childId, {
  consentStore = defaultConsentStore,
  api: source = { getChildConsent, saveChildConsent },
  isActive, onConfirmed, onConflict, revisions, checkPower,
} = {}) {
  const api = guardedApi(source, isActive, checkPower);
  const meta = await readSyncMeta(childId);
  const local = await consentStore.loadConsent(childId);
  if (local && meta.consentFingerprint !== keys.consent(local)) {
    let pending = local;
    const base = Number(meta.consentFingerprint?.split(':')[0] || 0);
    const version = revisions?.consent;
    if (version && version !== base) {
      const latest = (await api.getChildConsent(childId))?.data?.consent;
      if (!latest || latest.version !== version) {
        throw Object.assign(new Error('Permission version changed'), { response: { status: 409 } });
      }
      if (confirmsChoices(local, latest)) {
        await writeSyncMeta(childId, { ...meta, consentFingerprint: keys.consent(local) });
        return false;
      }
      pending = await consentStore.resolveConsentConflict(childId, local, latest, base);
      if (!pending) throw new Error('Permissions changed during sync.');
      onConflict?.('consent');
    }
    const result = await api.saveChildConsent(childId, pending, ...(revisions ? [version] : []));
    if (!confirmsChoices(pending, result?.data?.consent)) {
      if (revisions) throw new Error('Permission sync was not confirmed.');
      // Compatibility for callers without a version snapshot.
      const latest = await api.getChildConsent(childId);
      onConflict?.('consent');
      pending = await consentStore.resolveConsentConflict(childId, local, latest?.data?.consent);
      if (!pending) throw new Error('Permissions changed during sync.');
      const retry = await api.saveChildConsent(childId, pending);
      if (!confirmsChoices(pending, retry?.data?.consent)) throw new Error('Permission sync was not confirmed.');
    }
    checkActive(isActive);
    await writeSyncMeta(childId, { ...meta, consentFingerprint: keys.consent(pending) });
    onConfirmed?.(1);
    return true;
  }

  if (revisions && (local?.version ?? 0) === revisions.consent) return false;
  const res = await api.getChildConsent(childId);
  const remote = res?.data?.consent;
  if (revisions && (!remote || remote.childId !== childId || remote.version < revisions.consent)) {
    throw new Error('Cannot confirm cloud permissions');
  }
  if (remote && await consentStore.restoreConsent(childId, remote, local)) {
    await writeSyncMeta(childId, { ...meta, consentFingerprint: keys.consent(remote) });
  }
  return false;
}
