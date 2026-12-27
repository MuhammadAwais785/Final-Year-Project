import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useScreenInFront } from '../../navigation/useScreenInFront';
import { currentTaskId } from './baseline';
import { BaselineRecognizer } from './baselineRecognizer';
import { scoreAttempt } from './baselineScoring';
import { saveBaseline } from './baselineStore';
import { subscribeConsent } from './consentStore';
import { speechLanguage, taskById } from './speechChecklist';

// The recorder owns capture. Only this hook can advance the visible task, and
// only after its new state is durable. Retrying storage never records again.
export default function useBaselineSession({ record, now, onSaved, onExit, services }) {
  const { childId } = record;
  const task = taskById.get(currentTaskId(record));
  const language = speechLanguage(record);
  const inFront = useScreenInFront();
  const [capture] = useState(() => new BaselineRecognizer(services));
  const [phase, setPhase] = useState('ready');
  const [notice, setNotice] = useState(null);
  const active = useRef(true);
  const working = useRef(false);
  const pending = useRef(null);
  const request = useRef(0);

  const cancel = useCallback(() => {
    request.current++;
    capture.cancel();
  }, [capture]);

  const pause = useCallback((reason) => {
    cancel();
    if (pending.current) return;
    working.current = false;
    setPhase('ready');
    setNotice(reason);
  }, [cancel]);

  useEffect(() => {
    active.current = true;
    const handleState = (state) => { if (state !== 'active') pause('paused'); };
    const subscription = AppState.addEventListener('change', handleState);
    const unsubscribe = subscribeConsent(childId, (consent) => {
      if (!consent.audioLocalAllowed) pause('consentNeeded');
    });
    return () => {
      active.current = false;
      cancel();
      subscription.remove();
      unsubscribe();
    };
  }, [cancel, childId, pause]);

  useEffect(() => { if (!inFront) pause('paused'); }, [inFront, pause]);

  const persist = async (update) => {
    working.current = true;
    pending.current = update;
    setPhase('saving');
    try {
      await saveBaseline(update.next);
    } catch {
      if (active.current) {
        working.current = false;
        setPhase('saveFailed');
      }
      return;
    }
    if (!active.current) return;
    pending.current = null;
    working.current = false;
    if (update.exit) return onExit?.();
    setPhase('ready');
    setNotice(update.message);
    onSaved(update.next);
  };

  const answer = (outcome) => {
    const next = scoreAttempt(record, outcome, now());
    const advanced = next.responses.length > record.responses.length;
    const result = advanced ? next.responses[next.responses.length - 1].result : outcome.status;
    const message = result === 'inconclusive' && advanced ? 'unscored'
      : result === 'incorrect' && advanced ? 'practice' : result;
    return persist({ next, message });
  };

  const start = async () => {
    if (working.current || !inFront || !task || (AppState.currentState && AppState.currentState !== 'active')) return;
    if (pending.current) return persist(pending.current);
    working.current = true;
    const token = ++request.current;
    const manual = phase === 'manual';
    setPhase('preparing');
    setNotice(null);
    const outcome = await capture.ask({ childId, task, language, manual, onPhase: setPhase });
    if (!active.current || request.current !== token || !outcome) return;
    if (outcome.error || outcome.manual) {
      working.current = false;
      setPhase(outcome.manual ? 'manual' : 'ready');
      setNotice(outcome.error || null);
      return;
    }
    await answer(outcome);
  };

  const skip = () => {
    if (working.current || pending.current) return;
    return answer({ status: 'skipped' });
  };
  const later = () => {
    if (pending.current) return;
    pause('paused');
    return persist({ next: record, exit: true });
  };

  return { task, language, phase, notice, start, skip, later, pause };
}
