import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ChildPage from '../../components/ChildPage';
import HoldToExitButton from '../../components/HoldToExitButton';
import ParentIcon from '../../components/ParentIcon';
import StarCounter from '../../components/StarCounter';
import { useChildProfile } from '../../context/ChildProfileContext';
import { GAME } from '../../utils/constants';
import { colors, spacing } from '../../theme';
import { goalReachedBy } from '../m01_onboarding/goalMilestone';
import { captureGesture } from '../m02_avatar/doctorMotion';
import { useDoctorVoice } from '../m02_avatar/useDoctorVoice';
import { useDoctorAttention } from '../m02_avatar/useDoctorAttention';
import { AttentionPause, CameraControl } from '../m02_avatar/AttentionControls';
import { wordClarity } from './clarity';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import HeardCard from './HeardCard';
import ListenControl from './ListenControl';
import { resolveSpeechTurn } from './speechTurn';
import { cancelListening, listenForPrompt } from './playPrompt';
import PromptCard from './PromptCard';
import { wordsToReview } from '../m06_difficulty/nextDifficulty';
import * as defaultHelper from './helperStore';
import { createRound, currentPromptId, pickPrompts, summarize, withReview } from './round';
import RoundProgress from './RoundProgress';
import { useGameRewards } from './useGameRewards';
import { RewardSaveNotice } from './RewardStars';
import * as defaultSessions from './sessionStore';
import RoundSummary from './RoundSummary';
import { recognizer as defaultRecognizer } from './speech';

// Saves a round as a session. Failures are swallowed: a storage problem must not break the game (UC-5 POST-1).
const persist = (sessions, childId, activity, level, startedAt, endedAt, state, partial, onSessionSaved) => {
  const payload = {
    activity,
    ...(level !== undefined ? { level } : {}),
    startedAt,
    endedAt,
    partial,
    round: state,
  };
  sessions.saveSession(childId, payload)
    .then((saved) => onSessionSaved?.(saved))
    .catch(() => {});
};

/**
 * Shared screen for the speech games: object naming (UC-11), colour matching (UC-12) and sound imitation (UC-13) (UI-3, UI-4, UI-7).
 * `content` is { itemById(id), itemIds(level), text: { en, ur }, activity, scoreByLevel? }; PromptCard shows an icon or a swatch.
 * scoreByLevel: the recogniser gets the item's level so it uses level thresholds (sound imitation, BR-16).
 * Owns the round state and the listen loop: listen -> applyResult -> feedback.
 * 'ready' offers the same prompt without a miss. 'paused' holds the round until resume.
 * recognizer, itemIds, roundSize and voice are props so tests can script the answers and the Doctor's voice.
 * The Doctor speaks every line (FR-5) but the mic must never hear him: each listen starts only after the line
 * has finished and stopSpeaking() was called. No voice -> text only (SI-3, R-07).
 * content.promptLine?(item, language, text) can add to the spoken prompt (sound imitation says the sound).
 */
export default function SpeechGameScreen({
  content,
  recognizer = defaultRecognizer,
  voice,
  itemIds,
  orderPrompts,
  reviewIds,
  level,
  roundSize = GAME.ROUND_SIZE,
  startStars = 0,
  now = Date.now,
  rewards,
  sessions = defaultSessions,
  onSessionSaved,
  onDone,
  onExit,
  helper = defaultHelper,
}) {
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = content.text[language];
  const ids = itemIds ?? content.itemIds();

  const newRound = (avoid) => {
    // Preserve level and age filters. The first round brings missed words to
    // the front within each focus category. A replay uses the normal shuffle.
    const review = !avoid && reviewIds?.length;
    const order = (shuffled, size) => {
      if (review) shuffled.sort((a, b) => Number(reviewIds.includes(b)) - Number(reviewIds.includes(a)));
      return orderPrompts ? orderPrompts(shuffled, size) : shuffled;
    };
    return createRound(pickPrompts(ids, roundSize, Math.random, avoid, order));
  };
  const [round, setRound] = useState(() => newRound());
  const [shownId, setShownId] = useState(() => currentPromptId(round));
  const [phase, setPhaseState] = useState(round.finished ? 'done' : 'listening');
  const [capturePhase, setCapturePhase] = useState('preparing');
  const [view, setView] = useState(null);
  const { visitStars, milestone, award, saveFailed, animate, newRound: resetMilestone } =
    useGameRewards(child?._id, content.activity, rewards);
  const [goalReached, setGoalReached] = useState(false);
  const roundRef = useRef(round);
  const mountedRef = useRef(true); // no setState after unmount
  const savedRoundRef = useRef(null); // the round whose session is already saved
  const startedAtRef = useRef(now()); // when the current round began (UC-5 POST-1)
  const pausedAt = useRef(null);
  const phaseRef = useRef(phase); // guards against a double tap before React re-renders
  const exitedRef = useRef(false); // once the child leaves, the mic never opens again
  const item = shownId ? content.itemById(shownId) : null;
  const doctor = useDoctorVoice(language, voice);
  const { speaking, say, stop } = doctor;
  const askLine = (it) => (content.promptLine ? content.promptLine(it, language, text) : text.ask);
  const pendingLineRef = useRef(item ? askLine(item) : null); // prompt line still to speak before listening
  const feedbackRequest = useRef(null);
  const [listenKey, setListenKey] = useState(0); // bumped to restart the listen after a replay
  const [helperOn, setHelperOn] = useState(false); // helper mode, per child (R-02)
  const [reviewKey, setReviewKey] = useState(0); // bumped by Play again: look for review words again

  const setPhase = useCallback((next) => {
    feedbackRequest.current = null;
    if (next === 'listening') setCapturePhase('preparing');
    if (next === 'listening' || next === 'paused' || next === 'done') setView(null);
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const finishTurn = useCallback((result) => {
    // A late result or a second press on the parent's helper must not
    // advance the next prompt or award it a second time (BR-11).
    const expected = result.judgedBy === 'parent' ? 'retry' : 'listening';
    if (exitedRef.current || phaseRef.current !== expected || roundRef.current.finished) return;
    const at = now();
    const turn = resolveSpeechTurn({
      round: roundRef.current, result, at, item, language, text, childName: child?.name,
    });
    roundRef.current = turn.state;
    setRound(turn.state);
    setView(turn.view);
    setPhase(turn.phase);
    if (turn.view.earned) award(turn.view.earned, at);
  }, [award, child?.name, item, language, now, setPhase, text]);

  // A real answer always finishes processing. Only an unanswered invitation
  // can lead to a rest, between attempts and without changing the round.
  const betweenAttempts = () => !exitedRef.current && ['ready', 'retry'].includes(phaseRef.current);
  const invitedDuringTurn = useRef(false);
  const attention = useDoctorAttention({
    child, voice: doctor, enabled: !round.finished && phase !== 'paused',
    receptive: ['listening', 'ready', 'retry'].includes(phase),
    onCue: () => { if (phaseRef.current === 'listening') invitedDuringTurn.current = true; },
    canSpeak: betweenAttempts, canPause: betweenAttempts,
    onPause: () => {
      pausedAt.current = now();
      setPhase('paused');
    },
  });
  const dismissInvitation = attention.dismiss;

  useEffect(() => {
    if (phase !== 'listening' || !item) return undefined;
    let active = true;
    invitedDuringTurn.current = false;
    (async () => {
      const line = pendingLineRef.current;
      pendingLineRef.current = null;
      if (line) await say(line); // the Doctor finishes first...
      if (!active || exitedRef.current) return;
      await stop(); // ...and is silent before the mic opens (otherwise it hears him)
      if (!active || exitedRef.current) return;
      const result = await listenForPrompt(recognizer, item, language, GAME.LISTEN_MS, {
        childId: child?._id,
        level: content.scoreByLevel ? item.level : undefined,
        onPhase: (stage) => {
          if (active && !exitedRef.current) setCapturePhase(stage);
        },
      });
      if (!active || exitedRef.current || !result) return; // cancelled or replaced: not a miss
      if (result.status === 'no_response' && invitedDuringTurn.current) {
        setPhase('ready');
        return;
      }
      dismissInvitation();
      finishTurn(result);
    })();
    return () => { active = false; };
  }, [phase, item, language, recognizer, say, stop, listenKey, content.scoreByLevel, child?._id, dismissInvitation, finishTurn, setPhase]);

  useEffect(() => () => { mountedRef.current = false; }, []);

  const childIdForHelper = child?._id;
  useEffect(() => {
    let active = true;
    Promise.resolve(helper.getHelperMode?.(childIdForHelper)).then((on) => { if (active) setHelperOn(on === true); }).catch(() => {});
    return () => { active = false; };
  }, [helper, childIdForHelper]);

  // Words missed in earlier rounds come back into the part of this round not reached yet (FR-17).
  useEffect(() => {
    if (!childIdForHelper || !sessions.getSessions || !sessions.getAttempts || itemIds) return undefined;
    let active = true;
    Promise.all([sessions.getSessions(childIdForHelper), sessions.getAttempts(childIdForHelper)]).then(([saved, attempts]) => {
      if (!active) return;
      const state = withReview(roundRef.current, wordsToReview(saved, attempts, content.activity, ids));
      if (state === roundRef.current) return;
      roundRef.current = state;
      setRound(state);
    }).catch(() => {});
    return () => { active = false; };
  }, [reviewKey, childIdForHelper]); // eslint-disable-line react-hooks/exhaustive-deps -- once per round

  // Save the session once. Stars were credited at answer time (FR-6).
  // Keyed by the round object, so re-renders, double taps and exit after Done cannot save twice.
  const childId = child?._id;
  const saveRound = (state) => {
    if (!childId || savedRoundRef.current === state || state.attemptLog.length === 0) return;
    savedRoundRef.current = state;
    // If the family leaves during a rest, time spent on the pause screen
    // must not extend the saved session.
    const end = pausedAt.current ?? now();
    persist(sessions, childId, content.activity, level, startedAtRef.current, end, state, !state.finished, (saved) => {
      if (state.finished) {
        goalReachedBy(saved).then((reached) => {
          if (reached && mountedRef.current && roundRef.current === state) setGoalReached(true);
        }).catch(() => {}); // The dashboard will derive progress from the stored round on its next read.
      }
      return onSessionSaved?.(saved);
    });
  };

  useEffect(() => { if (phase === 'done') saveRound(round); });

  // Leaving without the exit button still keeps the round.
  const saveRoundRef = useRef(saveRound);
  saveRoundRef.current = saveRound;
  useEffect(() => () => saveRoundRef.current(roundRef.current), []);

  // A late answer must never reach a screen that is gone (BR-20: nothing is kept either).
  useEffect(() => () => cancelListening(recognizer), [recognizer]);

  const listenAgain = () => {
    if (!betweenAttempts()) return;
    attention.dismiss();
    setPhase('listening');
  };

  const resume = () => {
    if (phaseRef.current !== 'paused') return;
    if (!roundRef.current.attemptLog.length) startedAtRef.current = now();
    pausedAt.current = null;
    pendingLineRef.current = askLine(item);
    setPhase('listening');
  };

  const next = () => {
    const state = roundRef.current;
    if (state.finished) {
      setPhase('done');
      return;
    }
    const id = currentPromptId(state);
    pendingLineRef.current = askLine(content.itemById(id));
    setShownId(id);
    setPhase('listening');
  };

  // Helper mode: the grown-up beside the child counts the answer as right. Recorded as judged by the parent.
  const helperSaidIt = () => {
    if (phaseRef.current !== 'retry') return;
    attention.dismiss();
    finishTurn({ status: 'recognized', score: null, judgedBy: 'parent' });
  };

  const playAgain = () => {
    if (phaseRef.current !== 'done') return;
    const fresh = newRound(round.promptIds[round.promptIds.length - 1]);
    roundRef.current = fresh;
    startedAtRef.current = now();
    setRound(fresh);
    const id = currentPromptId(fresh);
    stop();
    pendingLineRef.current = id ? askLine(content.itemById(id)) : null;
    setShownId(id);
    resetMilestone();
    setGoalReached(false);
    setReviewKey((k) => k + 1);
    setPhase(fresh.finished ? 'done' : 'listening');
  };

  const exit = () => {
    exitedRef.current = true;
    attention.turnOff();
    cancelListening(recognizer);
    stop();
    saveRound(roundRef.current);
    onExit?.();
  };

  const summary = summarize(round);
  const stars = startStars + visitStars;
  const total = round.promptIds.length;
  const words = phase === 'done' ? wordClarity(round).map((w) => ({ word: content.itemById(w.promptId)[language].word, level: w.level })) : [];
  const rtl = language === 'ur';

  const message = view?.message ?? text.ask;

  // The grown-up's button: after an unclear answer, or from the second miss in a row (helper mode only).
  const showHelper = helperOn && phase === 'retry' && (view?.unclear || round.consecutiveFails >= GAME.HINT_AFTER_FAILS);

  // A voice lookup can finish after a replay, a retry or an exit. Only the
  // latest feedback request may start speaking before the next recording.
  const speakFeedback = useCallback((line, personalized = false) => {
    const request = {};
    feedbackRequest.current = request;
    return say(line, { personalized, isActive: () => !exitedRef.current && feedbackRequest.current === request });
  }, [say]);

  useEffect(() => {
    if (view) speakFeedback(view.message, view.personalized);
    return () => { feedbackRequest.current = null; };
  }, [view, speakFeedback]);

  // Replay: while listening, stop the mic, say the prompt again, then listen again.
  const replay = () => {
    attention.dismiss();
    if (phaseRef.current === 'listening') {
      cancelListening(recognizer);
      setCapturePhase('preparing');
      pendingLineRef.current = item ? askLine(item) : null;
      stop();
      setListenKey((k) => k + 1);
    } else if (phaseRef.current === 'ready') speakFeedback(askLine(item));
    else speakFeedback(message, view?.personalized);
  };

  // The round's "listening" phase spans the whole turn. Only the recorder
  // can signal when the child should speak, including after a replay.
  const stage = phase === 'listening' ? (speaking ? 'speaking' : capturePhase) : null;
  const gesture = view?.gesture ?? captureGesture(stage);
  const nextAction = (phase === 'correct' || phase === 'moving_on') &&
    <ActionButton testID="next" title={text.next} variant="play" language={language} onPress={next}
      leading={<ParentIcon name="chevron" rtl={rtl} color={colors.card} />} />;

  return <ChildPage language={language} exitLabel={text.exit} onExit={exit}
    header={phase !== 'done' && <CameraControl attention={attention} language={language} />}>
    <View style={[styles.topBar, rtl && styles.rowRtl]}>
      <RoundProgress total={total} done={phase === 'done' ? total : summary.practiced} language={language} />
      <StarCounter count={stars} language={language} />
    </View>
    {saveFailed && <RewardSaveNotice language={language} />}

    {phase === 'paused' ? <AttentionPause language={language} onResume={resume} /> : phase === 'done'
      ? <RoundSummary text={text} summary={summary} words={words} language={language} milestone={milestone} goalReached={goalReached} voice={voice} onPlayAgain={playAgain} onDone={onDone} />
      : <>
        <PromptCard item={item} language={language} stars={view?.earned} animate={animate} />
        {view?.heard && <HeardCard heard={view.heard.heard} level={view.heard.level} language={language} />}
        <DoctorPrompt variant="game" message={attention.message || message} language={language} speaking={speaking} onReplay={replay}
          gesture={attention.gesture || gesture} hint={view?.hint && !attention.message} action={nextAction} />
        {!nextAction && <ListenControl stage={stage} label={stage ? text[stage] : text.speak} language={language} onPress={listenAgain} />}
        {showHelper && <View testID="helper-right"><HoldToExitButton label={text.helperRight} hint={text.helperHint} language={language} onExit={helperSaidIt} /></View>}
      </>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  rowRtl: { flexDirection: 'row-reverse' },
});
