import { useCallback, useEffect, useRef, useState } from 'react';
import { createClientId } from '../../utils/helpers';
import { completionSticker } from '../../../../backend/src/shared/trophyPolicy';
import { finishCheckpoint } from './rewardStore';
import { savePlayReward } from './playRewardStore';

// Record the last successful action, even if the child leaves during the
// celebration. Closing early saves only the stars from completed turns.
export default function usePlayReceipt(childId, mode, onSaved, playing, now) {
  const active = useRef(true);
  const pending = useRef(null);
  const [clientId, setClientId] = useState(createClientId);
  const [result, setResult] = useState(null);
  const timer = useRef({ elapsed: 0, since: null });

  // Count only active play, excluding time spent paused or off screen.
  useEffect(() => {
    if (!playing) return undefined;
    const clock = timer.current;
    clock.since = now();
    return () => {
      clock.elapsed += Math.max(0, now() - clock.since);
      clock.since = null;
    };
  }, [playing, clientId, now]);

  const finish = useCallback(() => {
    const row = pending.current;
    if (!row || row.saving) return;
    row.saving = true;
    if (active.current) setResult({ saving: true });
    const { record, notify } = row;
    savePlayReward(record).then(() => {
      finishCheckpoint(record.childId, record.clientId).catch(() => {});
      if (active.current && pending.current === row) setResult({ sticker: completionSticker(record) });
      Promise.resolve().then(() => notify?.()).catch(() => {});
    }).catch(() => {
      if (active.current && pending.current === row) setResult({ failed: true });
    });
  }, []);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      finish();
    };
  }, [finish]);

  function recordTurn(stars, endedAt, award) {
    if (!active.current || pending.current?.saving) return;
    if (!childId) { award(stars, endedAt); return; }
    const previous = pending.current?.record;
    const { elapsed, since } = timer.current;
    const durationMs = Math.min(endedAt, elapsed + Math.max(0, endedAt - (since ?? endedAt)));
    const record = { childId, mode, clientId, endedAt, durationMs,
      turns: (previous?.turns ?? 0) + 1, stars: (previous?.stars ?? 0) + stars };
    award(stars, endedAt, { id: clientId, turn: record.turns, stars: record.stars, play: record });
    pending.current = { record, notify: onSaved };
    if (completionSticker(record)) finish();
  }

  function reset() {
    finish();
    pending.current = null;
    timer.current = { elapsed: 0, since: null };
    setClientId(createClientId());
    setResult(null);
  }

  return { clientId, recordTurn, finish, reset, saving: result?.saving, sticker: result?.sticker, failed: result?.failed };
}
