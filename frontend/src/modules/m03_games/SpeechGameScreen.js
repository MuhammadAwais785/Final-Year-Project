import React, { useEffect, useRef, useState } from 'react';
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
import defaultVoice from '../m02_avatar/doctorVoice';
import { captureGesture } from '../m02_avatar/doctorMotion';
import { useDoctorVoice } from '../m02_avatar/useDoctorVoice';
import { heardView, wordClarity } from './clarity';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import HeardCard from './HeardCard';
import ListenControl from './ListenControl';
import { hintText } from './itemShape';
import { cancelListening, listenForPrompt } from './playPrompt';
import PromptCard from './PromptCard';
import { wordsToReview } from '../m06_difficulty/nextDifficulty';
import * as defaultHelper from './helperStore';
import { applyResult, createRound, currentPromptId, pickPrompts, summarize, withReview } from './round';
import RoundProgress from './RoundProgress';
import * as defaultRewards from './rewardStore';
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
 * phase: 'listening' | 'retry' (message shown, tap the mic) | 'correct' | 'moving_on' | 'done'.
 * recognizer, itemIds, roundSize and voice are props so tests can script the answers and the Doctor's voice.
 * The Doctor speaks every line (FR-5) but the mic must never hear him: each listen starts only after the line
 * has finished and stopSpeaking() was called. No voice -> text only (SI-3, R-07).
 * content.promptLine?(item, language, text) can add to the spoken prompt (sound imitation says the sound).
 */
export default function SpeechGameScreen({
  content,
  recognizer = defaultRecognizer,
  voice = defaultVoice,
  itemIds,
  orderPrompts,
  reviewIds,
  level,
  roundSize = GAME.ROUND_SIZE,
  startStars = 0,
  now = Date.now,
  rewards = defaultRewards,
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
  const [view, setView] = useState({ feedback: null, earned: 0, heard: null });
  const [milestone, setMilestone] = useState(false);
  const [goalReached, setGoalReached] = useState(false);
  const roundRef = useRef(round);
  const mountedRef = useRef(true); // no setState after unmount
  const savedRoundRef = useRef(null); // the round whose stars are already saved
  const startedAtRef = useRef(now()); // when the current round began (UC-5 POST-1)
  const phaseRef = useRef(phase); // guards against a double tap before React re-renders
  const exitedRef = useRef(false); // once the child leaves, the mic never opens again
  const item = shownId ? content.itemById(shownId) : null;
  const { speaking, say, stop } = useDoctorVoice(language, voice);
  const askLine = (it) => (content.promptLine ? content.promptLine(it, language, text) : text.ask);
  const pendingLineRef = useRef(item ? askLine(item) : null); // prompt line still to speak before listening
  const [listenKey, setListenKey] = useState(0); // bumped to restart the listen after a replay
  const [helperOn, setHelperOn] = useState(false); // helper mode, per child (R-02)
  const [reviewKey, setReviewKey] = useState(0); // bumped by Play again: look for review words again

  const setPhase = (next) => {
    if (next === 'listening') setCapturePhase('preparing');
    phaseRef.current = next;
    setPhaseState(next);
  };

  useEffect(() => {
    if (phase !== 'listening' || !item) return undefined;
    let active = true;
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
      if (!active || !result) return; // cancelled or replaced: not a miss
      const { state, feedback } = applyResult(roundRef.current, result, now());
      roundRef.current = state;
      setRound(state);
      const ended = feedback === 'correct' || feedback === 'moving_on';
      // `heard` lives only in this view state for the current prompt: it is not in the round, so it is never saved (BR-20).
      setView({ feedback, earned: ended ? state.results[state.results.length - 1].stars : 0, heard: heardView(result), wrong: result.status === 'incorrect', status: result.status });
      setPhase(ended ? feedback : 'retry');
    })();
    return () => { active = false; };
  }, [phase, item, language, recognizer, now, say, stop, listenKey, content.scoreByLevel, child?._id]);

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

  // Save a round once: the session (UC-5 POST-1) and the stars it earned, finished or not (FR-6, FR-8).
  // Keyed by the round object, so re-renders, double taps and exit after Done cannot save twice.
  const childId = child?._id;
  const saveRound = (state) => {
    if (!childId || savedRoundRef.current === state || state.attemptLog.length === 0) return;
    savedRoundRef.current = state;
    persist(sessions, childId, content.activity, level, startedAtRef.current, now(), state, !state.finished, (saved) => {
      if (state.finished) {
        goalReachedBy(saved).then((reached) => {
          if (reached && mountedRef.current && roundRef.current === state) setGoalReached(true);
        }).catch(() => {}); // The dashboard will derive progress from the stored round on its next read.
      }
      return onSessionSaved?.(saved);
    });
    // Stars the child already saw count even if the round ends early (calming break, hold-to-exit) (BR-28).
    const earned = summarize(state).stars;
    if (earned <= 0) return;
    rewards.addStars(childId, earned, now()).then((result) => {
      // only for this round: a late result must not show the badge on the next one
      if (mountedRef.current && roundRef.current === state && result?.milestoneJustReached) setMilestone(true);
    }).catch(() => {}); // a storage failure must not break the summary
  };

  useEffect(() => { if (phase === 'done') saveRound(round); });

  // Leaving without the exit button still keeps the round.
  const saveRoundRef = useRef(saveRound);
  saveRoundRef.current = saveRound;
  useEffect(() => () => saveRoundRef.current(roundRef.current), []);

  // A late answer must never reach a screen that is gone (BR-20: nothing is kept either).
  useEffect(() => () => cancelListening(recognizer), [recognizer]);

  const listenAgain = () => {
    if (phaseRef.current !== 'retry') return;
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
    setView((v) => ({ ...v, heard: null }));
    setPhase('listening');
  };

  // Helper mode: the grown-up beside the child counts the answer as right. Recorded as judged by the parent.
  const helperSaidIt = () => {
    if (phaseRef.current !== 'retry') return;
    const { state } = applyResult(roundRef.current, { status: 'recognized', score: null, judgedBy: 'parent' }, now());
    roundRef.current = state;
    setRound(state);
    setView({ feedback: 'correct', earned: state.results[state.results.length - 1].stars, heard: null });
    setPhase('correct');
  };

  const playAgain = () => {
    const fresh = newRound(round.promptIds[round.promptIds.length - 1]);
    roundRef.current = fresh;
    startedAtRef.current = now();
    setRound(fresh);
    const id = currentPromptId(fresh);
    stop();
    pendingLineRef.current = id ? askLine(content.itemById(id)) : null;
    setShownId(id);
    setView({ feedback: null, earned: 0, heard: null });
    setMilestone(false);
    setGoalReached(false);
    setReviewKey((k) => k + 1);
    setPhase(fresh.finished ? 'done' : 'listening');
  };

  const exit = () => {
    exitedRef.current = true;
    cancelListening(recognizer);
    stop();
    saveRound(roundRef.current);
    onExit?.();
  };

  const summary = summarize(round);
  const stars = startStars + summary.stars;
  const total = round.promptIds.length;
  const words = phase === 'done' ? wordClarity(round).map((w) => ({ word: content.itemById(w.promptId)[language].word, level: w.level })) : [];
  const rtl = language === 'ur';

  let message = text.ask;
  if (phase === 'correct') message = text.correct;
  else if (phase === 'moving_on') message = text.movingOn;
  else if (phase === 'retry') {
    const { feedback, wrong } = view;
    // A different word is never praised: the Doctor says so kindly and helps at once. The hint ladder and stars stay with the round (BR-12, BR-13).
    message = wrong ? `${text.somethingElse} ${hintText(item, language, Math.max(1, round.hintLevel))}` : feedback === 'hint' ? hintText(item, language, round.hintLevel) : feedback === 'unclear' ? text.unclear : text.tryAgain;
  }

  // The grown-up's button: after an unclear answer, or from the second miss in a row (helper mode only).
  const showHelper = helperOn && phase === 'retry' && (view.status === 'inconclusive' || round.consecutiveFails >= 2);
  // Feedback is spoken as it appears (FR-5); the prompt itself is spoken by the listen effect above.
  useEffect(() => {
    if (phase === 'correct' || phase === 'moving_on' || phase === 'retry') say(message);
  }, [phase, view, message, say]);

  // Replay: while listening, stop the mic, say the prompt again, then listen again.
  const replay = () => {
    if (phaseRef.current === 'listening') {
      cancelListening(recognizer);
      setCapturePhase('preparing');
      pendingLineRef.current = item ? askLine(item) : null;
      stop();
      setListenKey((k) => k + 1);
    } else say(message);
  };

  // The round's "listening" phase spans the whole turn. Only the recorder
  // can signal when the child should speak, including after a replay.
  const stage = phase === 'listening' ? (speaking ? 'speaking' : capturePhase) : null;
  const hint = phase === 'retry' && (view.wrong || view.feedback === 'hint');
  let gesture = captureGesture(stage);
  if (phase === 'correct') gesture = 'highFive';
  else if (phase === 'retry' || phase === 'moving_on') gesture = view.feedback === 'hint' ? 'point' : 'encourage';

  return <ChildPage language={language} exitLabel={text.exit} onExit={exit}>
    <View style={[styles.topBar, rtl && styles.rowRtl]}>
      <RoundProgress total={total} done={phase === 'done' ? total : summary.practiced} language={language} />
      <StarCounter count={stars} language={language} />
    </View>

    {phase === 'done'
      ? <RoundSummary text={text} summary={summary} words={words} language={language} milestone={milestone} goalReached={goalReached} voice={voice} onPlayAgain={playAgain} onDone={onDone} />
      : <>
        <PromptCard item={item} language={language} correct={phase === 'correct'}
          earned={phase === 'correct' ? text.earned(view.earned) : undefined} />
        {view.heard && (phase === 'correct' || phase === 'retry') && <HeardCard heard={view.heard.heard} level={view.heard.level} language={language} />}
        <DoctorPrompt message={message} language={language} speaking={speaking} onReplay={replay}
          gesture={gesture} hint={hint} />
        {phase === 'correct' || phase === 'moving_on'
          ? <ActionButton testID="next" title={text.next} variant="play" language={language} onPress={next}
            leading={<ParentIcon name="chevron" rtl={rtl} color={colors.card} />} />
          : <ListenControl stage={stage} label={stage ? text[stage] : text.speak} language={language} onPress={listenAgain} />}
        {showHelper && <View testID="helper-right"><HoldToExitButton label={text.helperRight} hint={text.helperHint} language={language} onExit={helperSaidIt} /></View>}
      </>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  rowRtl: { flexDirection: 'row-reverse' },
});
