import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import HoldToExitButton from '../../components/HoldToExitButton';
import SpeechBubble from '../../components/SpeechBubble';
import StarCounter from '../../components/StarCounter';
import { useChildProfile } from '../../context/ChildProfileContext';
import { colors, spacing, textStyle } from '../../theme';
import { BLOW } from '../../utils/constants';
import { checkChildMicrophone } from '../m01_onboarding/microphoneAccess';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import defaultVoice from '../m02_avatar/doctorVoice';
import { useDoctorVoice } from '../m02_avatar/useDoctorVoice';
import { micStream } from '../m04_speech_ai/micStream';
import { balloonScale, nextFill } from './blowBalloon';
import { BLOW_TEXT } from './blowText';
import { createMicLevel } from './micLevel';
import * as defaultRewards from './rewardStore';

const BALLOON_BOX = 220;

/**
 * "Blow the balloon" (breath control). Only the microphone loudness is used, no speech model (BR-20: audio is never kept).
 * phase: 'starting' (asking the mic, Doctor speaks) | 'blowing' | 'popping' | 'done' | 'denied'.
 * The Doctor finishes his line before the mic opens, so it never hears him (same rule as the speech games).
 * Not a speech activity: nothing is saved as a session; stars go to the reward store (FR-6).
 * audioStream, requestMic, voice, rewards and now are props so tests can script them.
 */
export default function BlowBalloonScreen({
  audioStream = micStream,
  requestMic = checkChildMicrophone,
  voice = defaultVoice,
  rewards = defaultRewards,
  now = Date.now,
  startStars = 0,
  onDone,
  onExit,
}) {
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = BLOW_TEXT[language];
  const rtl = language === 'ur';
  const childId = child?._id;
  const { speaking, say, stop } = useDoctorVoice(language, voice);
  const mic = useMemo(() => createMicLevel({ audioStream, now }), [audioStream, now]);

  const [phase, setPhaseState] = useState('starting');
  const [fill, setFill] = useState(0);
  const [index, setIndex] = useState(0); // balloons popped so far in this round
  const [visitStars, setVisitStars] = useState(0); // stars popped this visit, across rounds
  const phaseRef = useRef(phase);
  const fillRef = useRef(0);
  const indexRef = useRef(0);
  const lastAtRef = useRef(null);
  const timerRef = useRef(null);
  const aliveRef = useRef(true);
  const runRef = useRef(0); // a newer start (retry, play again) cancels an older one

  const setPhase = (next) => { phaseRef.current = next; setPhaseState(next); };

  const pop = () => {
    setPhase('popping');
    if (childId) rewards.addStars(childId, BLOW.STARS, now()).catch(() => {}); // a storage problem must not break the game
    const popped = indexRef.current + 1;
    indexRef.current = popped;
    setIndex(popped);
    setVisitStars((s) => s + BLOW.STARS);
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
  useEffect(() => {
    if (phase === 'done') say(text.summary(BLOW.ROUND_BALLOONS));
  }, [phase, say, text]);

  const playAgain = () => {
    indexRef.current = 0;
    fillRef.current = 0;
    setIndex(0);
    setFill(0);
    begin(false);
  };

  const exit = () => {
    aliveRef.current = false;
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

  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.topBar, rtl && styles.rowRtl]}>
        <Text style={[textStyle('label', language), styles.counter]}>{text.balloonOf(current, BLOW.ROUND_BALLOONS)}</Text>
        <StarCounter count={startStars + earned} language={language} />
      </View>

      {phase === 'done'
        ? <View style={styles.center}>
          <Text testID="stars-burst" style={styles.burst}>{'⭐✨⭐'}</Text>
          <Text style={[textStyle('headlineMd', language), styles.title]}>{text.summary(BLOW.ROUND_BALLOONS)}</Text>
          <View style={styles.actions}>
            <ActionButton testID="play-again" title={text.playAgain} icon="↻" language={language} onPress={playAgain} />
            <ActionButton testID="done" title={text.done} variant="secondary" language={language} onPress={() => onDone?.(earned)} />
          </View>
        </View>
        : <>
          <View style={styles.balloonBox}>
            {phase === 'popping'
              ? <Text testID="pop" style={styles.burst}>{'⭐✨⭐'}</Text>
              : phase !== 'denied' && <Text testID="balloon" style={[styles.balloon, { transform: [{ scale: balloonScale(fill) }] }]}>{'\u{1F388}'}</Text>}
          </View>
          <View style={[styles.doctorRow, rtl && styles.rowRtl]}>
            <ChildDoctor size={110} speaking={speaking} language={language} />
            <View style={styles.bubble}><SpeechBubble text={message} language={language} tail="side" variant="childTitle" onReplay={phase === 'popping' || phase === 'starting' ? undefined : replay} /></View>
          </View>
          {phase === 'denied' && <ActionButton testID="retry" title={text.retry} language={language} onPress={() => begin(false)} />}
        </>}

      <HoldToExitButton label={text.exit} onExit={exit} language={language} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.childBackground },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.screen },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowRtl: { flexDirection: 'row-reverse' },
  counter: { color: colors.childText },
  center: { alignItems: 'center', gap: spacing.md },
  balloonBox: { height: BALLOON_BOX, alignItems: 'center', justifyContent: 'center' },
  balloon: { fontSize: 150, lineHeight: 180, textAlign: 'center' },
  burst: { fontSize: 64, lineHeight: 80, textAlign: 'center' },
  title: { color: colors.childText, textAlign: 'center' },
  doctorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bubble: { flex: 1 },
  actions: { alignSelf: 'stretch', gap: spacing.sm },
});
