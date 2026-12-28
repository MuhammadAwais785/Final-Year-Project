import { openCameraSession } from './cameraSession';
import { createVisionMonitor } from './visionMonitor';
import { saveAttention } from './attentionStore';

// The Doctor and the vision monitor consume one stream. Neither a dashboard
// nor a navigation listener can open a camera on its own.
export function subscribeHeadPose(childId, handlers) {
  const monitor = createVisionMonitor(handlers);
  return openCameraSession(childId, {
    onObservation: monitor.observe,
    onReset: monitor.reset,
    onStatus: handlers.onStatus,
    onSummary: async (summary, consent) => {
      try {
        const saved = await saveAttention(childId, summary, consent);
        if (!saved || consent.attentionMode !== 'sync') return;
      } catch {
        handlers.onHistoryError?.();
        return;
      }
      // A failed network request stays in the normal offline queue.
      try { await handlers.onSaved?.(); } catch {}
    },
  });
}
