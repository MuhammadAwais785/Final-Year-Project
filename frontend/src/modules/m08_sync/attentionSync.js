import { ATTENTION_BATCH_LIMIT } from '../../../../backend/src/shared/attentionPolicy';
import { markAttentionSynced, pendingAttention } from '../m05_vision_ai/attentionStore';
import { toSyncPayload } from './syncPayload';

// Read permission on every batch. The server counts new inserts, so replaying
// an already delivered batch may legitimately acknowledge zero new rows.
export async function syncAttention(childId, postSync, onConfirmed) {
  let acknowledged = 0;
  let previous;
  for (;;) {
    const pending = await pendingAttention(childId);
    if (!pending.length) return acknowledged;
    if (previous === pending[0].clientId) throw new Error('Could not update attention queue');
    previous = pending[0].clientId;
    const batch = pending.slice(0, ATTENTION_BATCH_LIMIT);
    const response = await postSync(toSyncPayload({ attentionSummaries: batch }));
    const count = response?.data?.syncedAttentionSummaries;
    if (!Number.isInteger(count) || count < 0 || count > batch.length) {
      throw new Error('Invalid attention sync acknowledgement');
    }
    await markAttentionSynced(childId, batch.map((row) => row.clientId));
    onConfirmed?.(batch.length);
    acknowledged += batch.length;
    if (batch.length === pending.length) return acknowledged;
  }
}
