import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ChildPage from '../../components/ChildPage';
import HoldToExitButton from '../../components/HoldToExitButton';
import ParentIcon from '../../components/ParentIcon';
import StarCounter from '../../components/StarCounter';
import { useChildProfile } from '../../context/ChildProfileContext';
import { GAME } from '../../utils/constants';
import { createClientId } from '../../utils/helpers';
import { focusSessionId } from '../../../../backend/src/shared/soundSessions';
import { PACES } from '../../../../backend/src/shared/difficultyPolicy';
import { colors, spacing } from '../../theme';
import useSpeechSession from './useSpeechSession';
import { clearResume, resumePrompts, speechCheckpoint } from './roundRecovery';
import useGameBreak from './useGameBreak';
import { captureGesture } from '../m02_avatar/doctorMotion';
import { useDoctorVoice } from '../m02_avatar/useDoctorVoice';
import { useDoctorAttention } from '../m02_avatar/useDoctorAttention';
import { AttentionPause, CameraControl } from '../m02_avatar/AttentionControls';
import { wordClarity } from './clarity';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import HeardCard from './HeardCard';
import ListenControl from './ListenControl';
import SpeechRecovery from './SpeechRecovery';
import { resolveSpeechTurn } from './speechTurn';
import { cancelListening } from './playPrompt';
import { startPromptCapture } from './promptCapture';
import PromptCard from './PromptCard';
import { createPracticeRound } from './practiceRound';
import * as defaultHelper from './helperStore';
import { currentPromptId, summarize } from './round';
import RoundProgress from './RoundProgress';
import { useGameRewards } from './useGameRewards';
import { RewardSaveNotice } from './RewardStars';
import * as defaultSessions from './sessionStore';
import RoundSummary from './RoundSummary';
import { speechRecognizer as defaultRecognizer } from '../m04_speech_ai';
import { useSpeechCheck } from '../m04_speech_ai/deviceCheck/SpeechCheckContext';
import { useFeedbackFrame } from '../m04_speech_ai/deviceCheck/useFeedbackFrame';

/**
 * Shared screen for the speech games: object naming (UC-11), colour matching (UC-12) and sound imitation (UC-13) (UI-3, UI-4, UI-7).
 * `content` supplies itemById(id), itemIds(level, age), text, activity and optional showTranslation.
 * evaluateAnswer?(result, item, language) can check the complete spoken phrase before awarding stars.
 * speechTask selects the scoring rules once per round, including on Play again.
 * Owns the round state and the listen loop: listen -> applyResult -> feedback.
 * 'ready' offers the same prompt after interruption. 'blocked' needs device recovery.
 * 'paused' holds the round for an attention break.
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
  focusSkills,
  levelPlan,
  level,
  roundSize = GAME.ROUND_SIZE,
  startStars = 0,
  now = Date.now,
  rewards,
  sessions = defaultSessions,
  onSessionSaved,
  onOpenParent,
  breakRef,
  onRecovery,
  onRecoveryDone,
  onPlayAgain,
  onDone,
  onExit,
  helper = defaultHelper,
}) {
  const { child } = useChildProfile();
  const speechCheck = useSpeechCheck();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = content.text[language];
  // The active plan stays fixed until the child explicitly starts another round.
  const [activePlan, setActivePlan] = useState(itemIds ? null : levelPlan);
  const newRound = (plan, avoid) => ({
    ...createPracticeRound({
      content, level, language, age: child?.age, itemIds, roundSize, plan, orderPrompts, focusSkills, avoid,
    }),
    clientId: content.focused ? focusSessionId(createClientId()) : createClientId(),
  });
  const [round, setRound] = useState(() => {
    const fresh = newRound(activePlan);
    if (itemIds || content.focused || !child?._id) return fresh;
    const remaining = resumePrompts(child, content, activePlan?.level ?? level);
    return remaining ? { ...fresh, promptIds: remaining, finished: false } : fresh;
  });
  const [shownId, setShownId] = useState(() => currentPromptId(round));
  const [phase, setPhaseState] = useState(round.finished ? 'done' : 'listening');
  const [capturePhase, setCapturePhase] = useState('preparing');
  const [view, setView] = useState(null);
  const { visitStars, milestone, award, saveFailed, animate, newRound: resetMilestone } =
    useGameRewards(child?._id, content.activity, rewards);
  const roundRef = useRef(round);
  const startedAtRef = useRef(now()); // when the current round began (UC-5 POST-1)
  const pausedAt = useRef(null);
  const pausedMs = useRef(0);
  const processing = useRef(false);
  const currentTrial = useRef(null);
  const phaseRef = useRef(phase); // guards against a double tap before React re-renders
  const exitedRef = useRef(false); // once the child leaves, the mic never opens again
  const item = shownId ? content.itemById(shownId) : null;
  const pace = PACES[activePlan?.pace] ?? PACES.normal;
  const previousAnswer = round.attemptLog[round.attemptLog.length - 1];
  const retrySilence = round.attempts > 0 && previousAnswer?.status === 'no_response';
  const listenMs = retrySilence ? Math.max(pace.listenMs, PACES.gentle.listenMs) : pace.listenMs;
  const doctor = useDoctorVoice(language, voice, pace.rate);
  const { speaking, say, stop, inFront } = doctor;
  const askLine = (it, slow = false) => ({
    text: content.promptLine ? content.promptLine(it, language, text, roundRef.current.index) : text.ask,
    reference: content.reference?.(it),
    slow: slow || (content.focused === true && roundRef.current.index === 0),
  });
  const pendingLineRef = useRef(item ? askLine(item) : null); // prompt line still to speak before listening
  const feedbackRequest = useRef(null);
  const [listenKey, setListenKey] = useState(0); // bumped to restart the listen after a replay
  const [helperOn, setHelperOn] = useState(false); // helper mode, per child (R-02)

  const setPhase = useCallback((next) => {
    feedbackRequest.current = null;
    if (next === 'listening') {
      processing.current = false;
      setCapturePhase('preparing');
    }
    if (next === 'listening' || next === 'paused' || next === 'done') setView(null);
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const finishTurn = useCallback((result, trial) => {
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
    const attempts = turn.state.attemptLog;
    const markFeedback = trial?.answer(attempts[attempts.length - 1]);
    setView(markFeedback ? { ...turn.view, markFeedback } : turn.view);
    setPhase(turn.phase);
    if (!itemIds && !content.focused) clearResume(child?._id, content);
    const checkpoint = speechCheckpoint(turn.state, {
      child, content, level, plan: activePlan, startedAt: startedAtRef, pausedAt, pausedMs, fixed: !!itemIds,
    }, at);
    award(turn.view.earned || 0, at, checkpoint);
  }, [award, child, content, level, activePlan, itemIds, item, language, now, setPhase, text]);

  // A real answer always finishes processing. Only an unanswered invitation
  // can lead to a rest, between attempts and without changing the round.
  const betweenAttempts = () => !exitedRef.current && ['ready', 'retry'].includes(phaseRef.current);
  // A manual pause waits for scoring. A sustained signal interrupts even
  // pending recognition. Invalidating the phase first rejects a late result.
  const canRest = () => betweenAttempts() || (!exitedRef.current &&
    phaseRef.current === 'listening' && !processing.current);
  const interrupt = () => {
    if (exitedRef.current || !inFront || roundRef.current.finished ||
        ['paused', 'blocked', 'done'].includes(phaseRef.current)) return false;
    const recording = phaseRef.current === 'listening';
    pausedAt.current = now();
    setPhase('paused');
    if (recording) {
      currentTrial.current?.interrupted();
      cancelListening(recognizer);
    }
    stop();
    return true;
  };
  const pause = () => { if (canRest()) interrupt(); };
  const invitedDuringTurn = useRef(false);
  const attention = useDoctorAttention({
    sessionClientId: round.clientId,
    child, voice: doctor, roundEnded: round.finished, enabled: phase !== 'paused' && phase !== 'blocked',
    receptive: ['listening', 'ready', 'retry'].includes(phase),
    onCue: () => { if (phaseRef.current === 'listening') invitedDuringTurn.current = true; },
    canSpeak: betweenAttempts, canPause: betweenAttempts,
    onPause: pause, onSessionSaved,
  });
  const dismissInvitation = attention.dismiss;

  useFeedbackFrame(view?.markFeedback, inFront, Boolean(attention.message));

  useEffect(() => {
    if (phase === 'done') speechCheck?.finish();
  }, [phase, speechCheck]);

  useEffect(() => {
    if (phase !== 'listening' || !item) return undefined;
    const line = pendingLineRef.current;
    const trial = speechCheck?.begin(round.policy);
    currentTrial.current = trial;
    invitedDuringTurn.current = false;
    return startPromptCapture({
      recognizer, item, language, line, say, stop, inFront, childId: child?._id,
      policy: round.policy, listenMs,
      level: round.policy.task === 'imitation' ? item.level : undefined,
      // A replay replaces the line immediately, even before effect cleanup.
      isCurrent: () => !exitedRef.current && phaseRef.current === 'listening' && pendingLineRef.current === line,
      onStage: (stage) => {
        processing.current = stage === 'processing';
        setCapturePhase(stage);
      },
      onSpeechEnd: trial?.onSpeechEnd,
      onInterrupt: () => {
        trial?.interrupted();
        setPhase('ready');
      },
      onFailure: (error) => {
        trial?.failed();
        dismissInvitation();
        pausedAt.current = now();
        setView({ error });
        setPhase('blocked');
      },
      onAnswer: (result) => {
        if (result.status === 'no_response' && invitedDuringTurn.current) {
          setPhase('ready');
          return;
        }
        dismissInvitation();
        finishTurn(content.evaluateAnswer ? content.evaluateAnswer(result, item, language, round.policy) : result, trial);
      },
    });
  }, [phase, round.policy, item, language, inFront, recognizer, say, stop, listenKey, content, child?._id,
    dismissInvitation, finishTurn, setPhase, now, speechCheck, listenMs]);

  const childIdForHelper = child?._id;
  useEffect(() => {
    let active = true;
    Promise.resolve(helper.getHelperMode?.(childIdForHelper)).then((on) => { if (active) setHelperOn(on === true); }).catch(() => {});
    return () => { active = false; };
  }, [helper, childIdForHelper]);

  const session = useSpeechSession({
    sessions, child, content, level, plan: activePlan,
    round, roundRef, done: phase === 'done',
    startedAt: startedAtRef, pausedAt, pausedMs, now, onSessionSaved,
  });

  // A late answer must never reach a screen that is gone (BR-20: nothing is kept either).
  useEffect(() => () => cancelListening(recognizer), [recognizer]);

  const listenAgain = () => {
    if (!betweenAttempts()) return;
    attention.dismiss();
    pendingLineRef.current = retrySilence && !view?.hint ? askLine(item) : null;
    setPhase('listening');
  };

  const resume = () => {
    if (exitedRef.current || !inFront || !['paused', 'blocked'].includes(phaseRef.current)) return;
    const at = now();
    if (!roundRef.current.attemptLog.length) {
      startedAtRef.current = at;
      pausedMs.current = 0;
    } else if (pausedAt.current != null) pausedMs.current += Math.max(0, at - pausedAt.current);
    pausedAt.current = null;
    // Feedback can still show the last picture after the round advanced.
    const id = currentPromptId(roundRef.current);
    setShownId(id);
    pendingLineRef.current = askLine(content.itemById(id));
    setPhase('listening');
  };

  const next = () => {
    if (exitedRef.current || !['correct', 'moving_on'].includes(phaseRef.current)) return;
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
    if (phaseRef.current !== 'done' || session.saving || exitedRef.current) return;
    const nextPlan = session.nextPlan ?? activePlan;
    const fresh = newRound(nextPlan, round.promptIds[round.promptIds.length - 1]);
    setActivePlan(nextPlan);
    roundRef.current = fresh;
    startedAtRef.current = now();
    pausedMs.current = 0;
    setRound(fresh);
    const id = currentPromptId(fresh);
    stop();
    pendingLineRef.current = id ? askLine(content.itemById(id)) : null;
    setShownId(id);
    resetMilestone();
    setPhase(fresh.finished ? 'done' : 'listening');
  };

  const leave = (navigate) => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    speechCheck?.finish();
    attention.turnOff();
    cancelListening(recognizer);
    stop();
    session.save();
    navigate?.();
  };

  const summary = summarize(round);
  const stars = startStars + visitStars;
  const total = round.promptIds.length;
  const words = phase === 'done' ? wordClarity(round).map((w) => ({
    word: content.itemById(w.promptId)[language].word, level: w.level, improved: w.improved,
  })) : [];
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
    if (view?.message) speakFeedback(view.message, view.personalized);
    return () => { feedbackRequest.current = null; };
  }, [view, speakFeedback]);

  // A replay costs no attempt. The bubble replays feedback after a miss,
  // while the slow button always models the current target from the start.
  const replay = (slow = false) => {
    const current = phaseRef.current;
    if (!item || exitedRef.current || ['paused', 'done', 'blocked'].includes(current)) return;
    attention.dismiss();
    if (current === 'listening' || current === 'ready' || (slow && current === 'retry')) {
      pendingLineRef.current = askLine(item, slow);
      if (current === 'listening') cancelListening(recognizer);
      stop();
      setPhase('listening');
      setListenKey((k) => k + 1);
    } else speakFeedback(message, view?.personalized);
  };

  // The round's "listening" phase spans the whole turn. Only the recorder
  // can signal when the child should speak, including after a replay.
  const stage = phase === 'listening' ? (speaking ? 'speaking' : capturePhase) : null;
  const gesture = view?.gesture ?? captureGesture(stage);
  const nextAction = (phase === 'correct' || phase === 'moving_on') &&
    <ActionButton testID="next" title={text.next} variant="play" language={language} onPress={next}
      leading={<ParentIcon name="chevron" rtl={rtl} color={colors.card} />} />;

  const slowAction = content.slowReplay && ['ready', 'listening', 'retry'].includes(phase) &&
    <ActionButton testID="slow-replay" title={text.slow} variant="soft" language={language}
      leading={<ParentIcon name="speaker" />} onPress={() => replay(true)} />;

  const replayRound = onPlayAgain ? () => onPlayAgain(stars) : playAgain;
  const rest = useGameBreak({
    childId: child?._id, activity: content.activity, voice, breakRef, interrupt, stars,
    language, turnOff: attention.turnOff, sessionClientId: round.clientId,
    onRecovery, onSessionSaved, onExit: () => leave(onExit),
    isPaused: () => !exitedRef.current && phaseRef.current === 'paused', onResume: resume,
    onChangeGame: onDone && (() => leave(onDone)),
  });
  if (rest.screen) return rest.screen;
  return <ChildPage language={language} exitLabel={text.exit} onExit={() => leave(onExit)}
    header={phase !== 'done' && phase !== 'blocked' && <CameraControl attention={attention} language={language}
      onPause={canRest() ? pause : undefined} />}>
    <View style={[styles.topBar, rtl && styles.rowRtl]}>
      <RoundProgress total={total} done={phase === 'done' ? total : summary.practiced} language={language} />
      <StarCounter count={stars} language={language} />
    </View>
    {saveFailed && <RewardSaveNotice language={language} />}

    {phase !== 'paused' && phase !== 'done' &&
      <PromptCard item={item} language={language} showTranslation={content.showTranslation}
        stars={view?.earned} animate={animate} />}
    {phase === 'blocked' ?
      <SpeechRecovery reason={view?.error} language={language} onRetry={resume}
        onOpenParent={onOpenParent && (() => leave(onOpenParent))} onBack={onDone && (() => leave(onDone))} />
    : phase === 'paused' ? <AttentionPause language={language} {...rest.actions} /> : phase === 'done'
      ? <RoundSummary text={text} summary={summary} words={words} language={language} milestone={milestone}
          goalReached={session.goalReached} levelPlan={activePlan} progress={session} voice={voice}
          onPlayAgain={onRecoveryDone ? undefined : replayRound}
          onDone={onRecoveryDone ? () => leave(() => onRecoveryDone(visitStars)) : onDone} />
      : <>
        {view?.heard && <HeardCard heard={view.heard.heard} level={view.heard.level} language={language} />}
        <DoctorPrompt variant="game" message={attention.message || message} language={language} speaking={speaking} onReplay={() => replay()}
          gesture={attention.gesture || gesture} hint={view?.hint && !attention.message} action={nextAction || slowAction} />
        {!nextAction && <ListenControl stage={stage} label={stage ? text[stage] : text.speak} language={language} onPress={listenAgain} />}
        {showHelper && <View testID="helper-right"><HoldToExitButton label={text.helperRight} hint={text.helperHint} language={language} onExit={helperSaidIt} /></View>}
      </>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  rowRtl: { flexDirection: 'row-reverse' },
});
