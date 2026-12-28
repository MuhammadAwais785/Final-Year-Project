import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ChildPage, { Meadow } from '../../components/ChildPage';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import StarCounter from '../../components/StarCounter';
import { useChildProfile } from '../../context/ChildProfileContext';
import { colors, spacing, textStyle } from '../../theme';
import { BLOW } from '../../utils/constants';
import { checkChildMicrophone } from '../m01_onboarding/microphoneAccess';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { useDoctorVoice } from '../m02_avatar/useDoctorVoice';
import { doctorFeedback } from '../m02_avatar/doctorFeedback';
import { useDoctorAttention } from '../m02_avatar/useDoctorAttention';
import { AttentionPause, CameraControl } from '../m02_avatar/AttentionControls';
import { micStream } from '../m04_speech_ai/micStream';
import { balloonScale, nextFill } from './blowBalloon';
import { BLOW_TEXT } from './blowText';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import PlayActions from './PlayActions';
import { createMicLevel } from './micLevel';
import MilestoneBadge from './MilestoneBadge';
import { RewardSaveNotice, RewardStars } from './RewardStars';
import usePlayReceipt from './usePlayReceipt';
import useGameBreak from './useGameBreak';
import { CompletionAward } from './TrophyArt';
import { useGameRewards } from './useGameRewards';

const BALLOON_SIZE = 204;

/**
 * "Blow the balloon" (breath control). Only the microphone loudness is used, no speech model (BR-20: audio is never kept).
 * phase: 'starting' (asking the mic, Doctor speaks) | 'blowing' | 'popping' | 'done' | 'denied'.
 * The Doctor finishes his line before the mic opens, so it never hears him (same rule as the speech games).
 * Not a speech activity: the receipt holds active time and stars, with no speech score (FR-6).
 * audioStream, requestMic, voice, rewards and now are props so tests can script them.
 */
export default function BlowBalloonScreen({
  audioStream = micStream,
  requestMic = checkChildMicrophone,
  voice,
  rewards,
  now = Date.now,
  startStars = 0,
  onDone,
  onSessionSaved,
  onExit,
}) {
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = BLOW_TEXT[language];
  const rtl = language === 'ur';
  const childId = child?._id;
  const doctor = useDoctorVoice(language, voice);
  const { speaking, say, stop } = doctor;
  const mic = useMemo(() => createMicLevel({ audioStream, now }), [audioStream, now]);

  const [phase, setPhaseState] = useState('starting');
  const [fill, setFill] = useState(0);
  const [index, setIndex] = useState(0); // balloons popped so far in this round
  const { visitStars, milestone, award, saveFailed, animate, newRound } = useGameRewards(childId, BLOW.ACTIVITY, rewards);
  const receipt = usePlayReceipt(childId, BLOW.ACTIVITY, onSessionSaved, phase === 'blowing' && doctor.inFront, now);
  const phaseRef = useRef(phase);
  const fillRef = useRef(0);
  const indexRef = useRef(0);
  const lastAtRef = useRef(null);
  const timerRef = useRef(null);
  const aliveRef = useRef(true);
  const runRef = useRef(0); // a newer start (retry, play again) cancels an older one

  const setPhase = (next) => { phaseRef.current = next; setPhaseState(next); };

  // Blowing uses a continuous microphone. Keep the invitation visual so
  // the Doctor's voice cannot inflate a balloon or award a star.
  const pause = () => {
    if (phaseRef.current !== 'blowing' || !aliveRef.current) return;
    setPhase('paused');
    mic.stop();
    stop();
  };
  const attention = useDoctorAttention({
    sessionClientId: receipt.clientId,
    child, voice: doctor, roundEnded: index >= BLOW.ROUND_BALLOONS,
    enabled: phase === 'blowing' || phase === 'popping',
    receptive: phase === 'blowing', canSpeak: () => false,
    canPause: () => phaseRef.current === 'blowing' && aliveRef.current,
    onPause: pause, onSessionSaved,
  });

  const pop = () => {
    setPhase('popping');
    const at = now();
    receipt.recordTurn(BLOW.STARS, at, award);
    const popped = indexRef.current + 1;
    indexRef.current = popped;
    setIndex(popped);
    timerRef.current = setTimeout(() => {
      if (!aliveRef.current) return;
      fillRef.current = 0;
      setFill(0);
      lastAtRef.current = null;
      if (popped >= BLOW.ROUND_BALLOONS) {
        mic.stop();
        setPhase('done');
      } else {
        setPhase('blowing');
      }
    }, BLOW.POP_MS);
  };

  const onLevel = (level, at) => {
    if (phaseRef.current !== 'blowing') return;
    const dt = lastAtRef.current == null ? 0 : at - lastAtRef.current;
    lastAtRef.current = at;
    const next = nextFill(fillRef.current, level, dt);
    fillRef.current = next;
    setFill(next);
    if (next >= 1) pop();
  };

  // Permission, then the Doctor's line, then the mic (never while he speaks).
  const begin = async (withLine) => {
    const run = ++runRef.current;
    const stale = () => !aliveRef.current || runRef.current !== run;
    setPhase('starting');
    let granted = false;
    try { granted = (await requestMic(childId)) === 'granted'; } catch (_) { granted = false; }
    if (stale()) return;
    if (!granted) { setPhase('denied'); return; }
    if (withLine) await say(text.ask);
    if (stale()) return;
    await stop();
    if (stale()) return;
    try {
      await mic.start(onLevel);
    } catch (_) { // the mic is busy or failed: same gentle message, no crash
      if (!stale()) setPhase('denied');
      return;
    }
    if (stale()) { mic.stop(); return; }
    lastAtRef.current = null;
    setPhase('blowing');
  };
  const beginRef = useRef(begin);
  beginRef.current = begin;

  useEffect(() => {
    aliveRef.current = true;
    beginRef.current(true);
    return () => {
      aliveRef.current = false;
      runRef.current += 1;
      clearTimeout(timerRef.current);
      mic.stop(); // the mic always stops on exit or unmount
    };
  }, [mic]);

  // The Doctor sums up the round once the last balloon has popped (the mic is already off).
  const childName = child?.name?.trim();
  const summary = text.summary(BLOW.ROUND_BALLOONS);
  const closingLine = childName ? `${doctorFeedback('correct', language, childName).message} ${summary}` : summary;
  useEffect(() => {
    if (phase === 'done') say(closingLine, { personalized: !!childName });
  }, [phase, say, closingLine, childName]);

  const playAgain = () => {
    if (phaseRef.current !== 'done' || receipt.saving) return;
    receipt.reset();
    newRound();
    indexRef.current = 0;
    fillRef.current = 0;
    setIndex(0);
    setFill(0);
    begin(false);
  };

  const exit = () => {
    aliveRef.current = false;
    receipt.finish();
    attention.turnOff();
    clearTimeout(timerRef.current);
    mic.stop();
    stop();
    onExit?.(visitStars);
  };

  // Replay: while blowing, stop the mic, let the Doctor say the line, then open the mic again.
  const replay = () => {
    if (phaseRef.current === 'blowing') { mic.stop(); beginRef.current(true); }
    else if (phaseRef.current === 'denied') say(text.noMic);
  };

  const earned = visitStars;
  const current = Math.min(index + (phase === 'popping' ? 0 : 1), BLOW.ROUND_BALLOONS);
  const message = phase === 'denied' ? text.noMic : phase === 'popping' ? text.pop : text.ask;

  const denied = phase === 'denied';
  const popping = phase === 'popping';
  const gesture = popping ? 'nod' : phase === 'blowing' ? 'listen' : 'idle';
  const rest = useGameBreak({
    childId, activity: BLOW.ACTIVITY, voice, onExit: exit, onChangeGame: exit,
    sessionClientId: receipt.clientId,
    isPaused: () => aliveRef.current && phaseRef.current === 'paused', onResume: () => begin(true),
  });
  if (rest.screen) return rest.screen;
  return <ChildPage language={language} exitLabel={text.exit} onExit={exit}
    header={phase !== 'done' && <CameraControl attention={attention} language={language}
      onPause={phase === 'blowing' ? pause : undefined} />}>
    <View style={[styles.topBar, rtl && styles.rowRtl]}>
      <Text style={[textStyle('labelLg', language), styles.counter]}>{text.balloonOf(current, BLOW.ROUND_BALLOONS)}</Text>
      <StarCounter count={startStars + earned} language={language} />
    </View>
    {(saveFailed || receipt.failed) && <RewardSaveNotice language={language} />}
    {phase === 'paused' ? <AttentionPause language={language} {...rest.actions} /> : phase === 'done' ? <>
      <Meadow style={[styles.scene, styles.reward, rtl && styles.rowRtl]}>
        <ChildDoctor size={144} gesture="highFive" speaking={speaking} language={language} />
        <StoryPicture testID="stars-burst" name="trophy" size={144} />
      </Meadow>
      <Text style={[textStyle('headlineMd', language), styles.title]}>{closingLine}</Text>
      <CompletionAward sticker={receipt.sticker} language={language} />
      {milestone && <MilestoneBadge language={language} />}
      <PlayActions text={text} language={language} saving={receipt.saving} onPlayAgain={playAgain} onDone={() => onDone?.(earned)} />
    </> : <>
      <Meadow style={styles.scene}>
        {popping ? <View testID="pop"><RewardStars count={BLOW.STARS} language={language} animate={animate} large /></View>
          : denied ? <StoryPicture name="microphone" size={130} />
          : <View testID="balloon" style={[styles.balloon, { transform: [{ scale: balloonScale(fill) }] }]}>
            <StoryPicture name="balloon" size={BALLOON_SIZE} />
          </View>}
      </Meadow>
      <DoctorPrompt variant="game" message={attention.message || message} language={language} speaking={speaking}
        gesture={attention.gesture || gesture} onReplay={popping || phase === 'starting' ? undefined : replay} />
      {denied && <ActionButton testID="retry" title={text.retry} variant="play" language={language}
        leading={<ParentIcon name="retry" color={colors.card} />} onPress={() => begin(false)} />}
    </>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rowRtl: { flexDirection: 'row-reverse' },
  counter: { color: colors.childText, flexShrink: 1 },
  scene: { minHeight: BALLOON_SIZE + 64, alignItems: 'center', justifyContent: 'center' },
  reward: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  balloon: { alignSelf: 'center' },
  title: { color: colors.childText, textAlign: 'center' },
});
