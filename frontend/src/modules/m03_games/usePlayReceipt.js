import { useCallback, useEffect, useRef, useState } from 'react';
import { createClientId } from '../../utils/helpers';
import { completionSticker } from '../../../../backend/src/shared/trophyPolicy';
import { savePlayReward } from './playRewardStore';

// Record the last successful action, even if the child leaves during the
// celebration. Closing early saves only the stars from completed turns.
export default function usePlayReceipt(childId, mode, onSaved) {
  const active = useRef(true);
  const pending = useRef(null);
  const [clientId, setClientId] = useState(createClientId);
  const [result, setResult] = useState(null);

  const finish = useCallback(() => {
    const row = pending.current;
    if (!row || row.saving) return;
    row.saving = true;
    if (active.current) setResult({ saving: true });
    const { record, notify } = row;
    savePlayReward(record).then(() => {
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

  function recordTurn(stars, endedAt) {
    if (!childId || !active.current || pending.current?.saving) return;
    const previous = pending.current?.record;
    const record = { childId, mode, clientId, endedAt,
      turns: (previous?.turns ?? 0) + 1, stars: (previous?.stars ?? 0) + stars };
    pending.current = { record, notify: onSaved };
    if (completionSticker(record)) finish();
  }

  function reset() {
    finish();
    pending.current = null;
    setClientId(createClientId());
    setResult(null);
  }

  return { clientId, recordTurn, finish, reset, saving: result?.saving, sticker: result?.sticker, failed: result?.failed };
}
