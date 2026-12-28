import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ChildPage from '../../components/ChildPage';
import StarCounter from '../../components/StarCounter';
import { colors, spacing, textStyle } from '../../theme';
import { ACTIVITIES } from '../../utils/constants';
import { AttentionPause, CameraControl } from '../m02_avatar/AttentionControls';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import { useDoctorAttention } from '../m02_avatar/useDoctorAttention';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import ColourChoices from './ColourChoices';
import { colourItem } from './colourContent';
import { advanceMatch, chooseColour, createMatchRound, matchPrompt } from './colourMatchRound';
import { recordColourChoice } from './colourMatchStore';
import { MATCH_TEXT } from './colourText';
import PromptCard from './PromptCard';
import { RewardSaveNotice } from './RewardStars';
import RoundProgress from './RoundProgress';
import RoundSummary from './RoundSummary';
import { TOUCH } from '../../../../backend/src/shared/trophyPolicy';
import usePlayReceipt from './usePlayReceipt';
import useGameBreak from './useGameBreak';
import { useGameRewards } from './useGameRewards';

// UC-12 alternative flow. This screen never opens the recorder or saves
// speech attempts. Only encouragement stars use the shared reward store.
export default function ColourTouchRound({ child, language, level, roundSize, voice, rewards,
  startStars = 0, now = Date.now, onSessionSaved, onDone, onExit, breakRef, onRecovery }) {
  const childId = child?._id;
  const text = MATCH_TEXT[language];
  const start = (previous) => createMatchRound({ level, age: child?.age, size: roundSize, previous });
  const [round, setRound] = useState(() => start());
  const current = useRef(round);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [statsFailed, setStatsFailed] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const { visitStars, award, milestone, newRound, animate, saveFailed } =
    useGameRewards(childId, ACTIVITIES.COLOUR_MATCHING, rewards);
  const turn = round.turns[round.index];
  const waiting = !!turn && !round.earned && !paused;
  const message = paused ? null : matchPrompt(round, language, text);
  const doctor = useDoctorLine(message, language, { voice });
  const receipt = usePlayReceipt(childId, TOUCH, onSessionSaved, !!turn && !paused && doctor.inFront, now);
  const receptive = () => active.current && !pausedRef.current && current.current === round && waiting;
  const interrupt = () => {
    if (!active.current || !doctor.inFront || pausedRef.current || !turn) return false;
    pausedRef.current = true;
    doctor.stop();
    setPaused(true);
    return true;
  };
  const pause = () => { if (receptive()) interrupt(); };
  const resume = () => {
    if (!active.current || !doctor.inFront) return;
    pausedRef.current = false;
    setPaused(false);
  };
  const attention = useDoctorAttention({
    sessionClientId: receipt.clientId,
    child, roundEnded: !turn, enabled: !paused, receptive: waiting, voice: doctor,
    canSpeak: receptive, canPause: receptive, onPause: pause, onSessionSaved,
  });

  // Commit before awarding. An old tap cannot act on the following turn.
  function commit(next) {
    if (!active.current || pausedRef.current || current.current !== round || round === next) return false;
    current.current = next;
    setRound(next);
    return true;
  }

  function choose(id) {
    if (!receptive()) return;
    const next = chooseColour(round, id);
    if (!commit(next)) return;
    attention.dismiss();
    if (next.earned) {
      const at = now();
      receipt.recordTurn(next.earned, at, award);
    }
    if (childId && !round.misses.length) {
      recordColourChoice(childId, turn.target, id).catch(() => {
        if (active.current) setStatsFailed(true);
      });
    }
  }

  function replayRound() {
    if (turn || receipt.saving || current.current !== round) return;
    const previous = round.turns[round.index - 1]?.target;
    if (commit(start(previous))) { receipt.reset(); newRound(); }
  }

  function leave(destination) {
    if (!active.current) return;
    active.current = false;
    receipt.finish();
    attention.turnOff();
    doctor.stop();
    destination?.();
  }

  const total = round.turns.length;
  const done = round.index + Number(!!round.earned);
  const gesture = round.earned ? 'highFive' : round.misses.length ? 'encourage' : 'point';
  const next = !!round.earned && <ActionButton testID="next" title={text.next} variant="play"
    language={language} onPress={() => commit(advanceMatch(round))} />;

  const rest = useGameBreak({
    childId, activity: ACTIVITIES.COLOUR_MATCHING, voice, breakRef, interrupt, stars: startStars + visitStars,
    language, turnOff: attention.turnOff, sessionClientId: receipt.clientId,
    onRecovery, onSessionSaved, onExit: () => leave(onExit),
    isPaused: () => active.current && pausedRef.current, onResume: resume,
    onChangeGame: onDone && (() => leave(onDone)),
  });
  if (rest.screen) return rest.screen;
  return <ChildPage language={language} exitLabel={text.exit} onExit={() => leave(onExit)}
    header={!!turn && <CameraControl attention={attention} language={language} onPause={waiting ? pause : undefined} />}>
    <View style={[styles.topBar, language === 'ur' && styles.reverse]}>
      <RoundProgress total={total} done={done} language={language} />
      <StarCounter count={startStars + visitStars} language={language} />
    </View>
    {(saveFailed || receipt.failed) && <RewardSaveNotice language={language} />}
    {statsFailed && <Text accessibilityLiveRegion="polite" style={[textStyle('labelSm', language), styles.note]}>
      {text.saveFailed}
    </Text>}
    {paused ? <AttentionPause language={language} {...rest.actions} /> : !turn
      ? <RoundSummary sticker={receipt.sticker} savingReward={receipt.saving} summary={{ practiced: total, correct: round.firstTry, stars: round.stars }}
          language={language} text={text} milestone={milestone} voice={voice} onPlayAgain={replayRound} onDone={onDone} />
      : <>
        <PromptCard matching showTranslation item={colourItem(turn.target)} language={language}
          stars={round.earned} animate={animate} />
        {waiting && <ColourChoices turn={turn} misses={round.misses} language={language}
          hintLabel={text.hintLabel} onChoose={choose} />}
        <DoctorPrompt variant="game" language={language} message={attention.message || message}
          gesture={attention.gesture || gesture} speaking={doctor.speaking} action={next}
          onReplay={() => { attention.dismiss(); doctor.replay(); }} />
      </>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  reverse: { flexDirection: 'row-reverse' },
  note: { color: colors.textMuted, textAlign: 'center' },
});
