import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, spacing } from '../../theme';
import { useActiveScreen } from '../../hooks/useMotionAllowed';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import BreathingCircle from './BreathingCircle';
import { BREAK_TEXT } from './calmingBreakText';

export const BREATH_MS = 4000; // slow, even rhythm: 4 s in, 4 s out
export const BREATH_CYCLES = 3;

/**
 * Guided breathing (FR-20): in, out, in, out... for a fixed number of cycles, then onDone.
 * "I feel better" lets the child finish early (onSkip). All timers stop on unmount.
 */
export default function BreathingStep({ language, onDone, onSkip, breathMs = BREATH_MS, cycles = BREATH_CYCLES, voice }) {
  const text = BREAK_TEXT[language];
  const active = useActiveScreen();
  const [index, setIndex] = useState(0); // even = breathe in, odd = breathe out
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const phase = index % 2 === 0 ? 'in' : 'out';
  // Spoken softly, once per breath: young children cannot read the cue (FR-5, BR-30). The visual circle stays the main guide.
  const label = phase === 'in' ? text.breatheIn : text.breatheOut;
  const { speaking } = useDoctorLine(active ? label : null, language, { voice, soft: true });

  useEffect(() => {
    if (!active) return undefined;
    const timer = setTimeout(() => {
      if (index + 1 >= cycles * 2) doneRef.current?.();
      else setIndex(index + 1);
    }, breathMs);
    return () => clearTimeout(timer);
  }, [active, index, breathMs, cycles]);

  return <View style={styles.wrap}>
    <BreathingCircle phase={phase} durationMs={breathMs} label={label} language={language} speaking={speaking} />
    <View style={styles.action}>
      <ActionButton testID="feel-better" title={text.feelBetter} variant="finish" language={language} leading={<ParentIcon name="heart" color={colors.onMint} />} onPress={onSkip} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  action: { alignSelf: 'stretch' },
});
