import { attentionPayload } from '../../../../backend/src/shared/attentionPolicy';
import { scoredResponse } from '../../../../backend/src/shared/difficultyPolicy';

/**
 * Strips local-only fields (such as `synced`) so the payload strictly matches
 * the backend BR-20 / BR-25 allowlist (no audio, no transcripts, no camera frames).
 */
export function toSyncPayload({ playRewards = [], sessions = [], attempts = [], stressSummaries = [], breakEvents = [], attentionSummaries = [] }) {
  const payload = {
    sessions: sessions.map((s) => ({
      clientId: s.clientId,
      childId: s.childId,
      activity: s.activity,
      ...(s.contentBand !== undefined ? { contentBand: s.contentBand } : {}),
      ...(s.practiceLanguage ? { practiceLanguage: s.practiceLanguage } : {}),
      ...(s.level !== undefined ? { level: s.level } : {}),
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      ...(s.pausedMs > 0 ? { pausedMs: s.pausedMs } : {}),
      ...(s.manualLevel === true ? { manualLevel: true } : {}),
      stars: s.stars,
      practiced: s.practiced,
      correct: s.correct,
      partial: Boolean(s.partial),
    })),
    attempts: attempts.map((a) => ({
      sessionClientId: a.sessionClientId,
      promptId: a.promptId,
      status: a.status,
      ...scoredResponse(a),
      hintLevel: a.hintLevel ?? 0,
      at: a.at,
    })),
  };

  if (attentionSummaries.length) payload.attentionSummaries = attentionSummaries.map(attentionPayload);
  if (playRewards.length) {
    payload.playRewards = playRewards.map(({ childId, clientId, mode, turns, stars, endedAt, durationMs }) =>
      ({ childId, clientId, mode, turns, stars, endedAt, ...(durationMs != null ? { durationMs } : {}) }));
  }

  if (stressSummaries.length > 0) {
    payload.stressSummaries = stressSummaries.map((item) => ({
      clientId: item.clientId,
      childId: item.childId,
      activity: item.activity ?? null,
      avgStress: item.avgStress,
      peakStress: item.peakStress,
      sampleCount: item.sampleCount,
      ...(item.mood ? {
        sessionClientId: item.sessionClientId, consentVersion: item.consentVersion,
        mood: { happy: item.mood.happy, confused: item.mood.confused, frustrated: item.mood.frustrated },
      } : {}),
      at: item.at,
    }));
  }

  if (breakEvents.length > 0) {
    // Dismissing a cloud record never uploads the original measurements again.
    payload.breakEvents = breakEvents.map((item) => item.dismissalOnly ? {
      clientId: item.clientId, childId: item.childId, acknowledged: true,
    } : {
      clientId: item.clientId,
      childId: item.childId,
      activity: item.activity ?? null,
      triggerType: item.triggerType || 'sustained_stress',
      ...(item.sessionClientId ? { sessionClientId: item.sessionClientId } : {}),
      ...(item.recovery ? { recovery: item.recovery } : {}),
      ...(item.breathing ? { breathing: item.breathing } : {}),
      ...(item.media ? { media: item.media } : {}),
      ...(item.sound ? { sound: item.sound } : {}),
      ...(item.acknowledgedAt && item.recovery === 'persistent' ? { acknowledged: true } : {}),
      ...(item.avgStress !== undefined && item.avgStress !== null ? { avgStress: item.avgStress } : {}),
      ...(item.peakStress !== undefined && item.peakStress !== null ? { peakStress: item.peakStress } : {}),
      startedAt: item.startedAt,
      ...(item.endedAt !== undefined && item.endedAt !== null ? { endedAt: item.endedAt } : {}),
      completed: item.completed !== undefined ? Boolean(item.completed) : true,
    });
  }

  return payload;
}
