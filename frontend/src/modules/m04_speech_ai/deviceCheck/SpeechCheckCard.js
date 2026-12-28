import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../../components/ActionButton';
import ToggleSwitch from '../../../components/ToggleSwitch';
import { colors, radius, spacing, textStyle } from '../../../theme';
import { colourItem } from '../../m03_games/colourContent';
import { objectItem } from '../../m03_games/objectNamingContent';
import { soundItem } from '../../m03_games/soundContent';
import { useSpeechCheck } from './SpeechCheckContext';
import CheckResults, { milliseconds } from './CheckResults';
import { LABELS } from './speechCheck';
import { CHECK_TEXT } from './checkText';

const targets = { word: objectItem, colour: colourItem, imitation: soundItem, nature: soundItem };
const rowStyle = (language) => [styles.row, language === 'ur' && styles.flip];

const copyStyle = (language, variant = 'body') => [textStyle(variant, language), styles.copy];

function Setup({ check, language }) {
  const t = CHECK_TEXT[language];
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  if (!open) return <ActionButton title={t.open} variant="soft" language={language} onPress={() => setOpen(true)} />;
  return <>
    <Text style={copyStyle(language)}>{t.info}</Text>
    <View style={rowStyle(language)}>
      <Text style={[copyStyle(language, 'label'), styles.grow]}>{t.consent}</Text>
      <ToggleSwitch label={t.consent} value={consent} onValueChange={setConsent} />
    </View>
    {['quiet', 'noisy'].map((room) => <ActionButton key={room} title={t[room + 'Start']} language={language}
      variant="brand" disabled={!consent} onPress={() => check.arm(room)} />)}
    <ActionButton title={t.close} variant="quiet" language={language} onPress={() => {
      setConsent(false);
      setOpen(false);
    }} />
  </>;
}

function AttemptReview({ check, state, language }) {
  const t = CHECK_TEXT[language];
  const { rows, policy, phase } = state;
  const [index, setIndex] = useState(0);
  const answer = rows[index];
  const target = targets[policy.task]?.(answer.promptId)?.[policy.language]?.word ?? answer.promptId;
  const complete = rows.filter((row) => row.expected).length;
  const revealed = phase === 'results';
  return <>
    {!revealed && <Text style={copyStyle(language)}>{t.instruction}</Text>}
    <View style={styles.attempt}>
      <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.title]}>
        {t.attempt} {index + 1} / {rows.length} · {target}
      </Text>
      {revealed ? <>
        <Text style={copyStyle(language)}>{t.heard} · {t[answer.expected]}</Text>
        <Text style={copyStyle(language)}>{t.app} · {t[answer.status]}</Text>
        <Text style={copyStyle(language, 'label')}>{t.score} · {answer.score ?? '—'}</Text>
        <Text style={copyStyle(language, 'label')}>{t.delay} · {milliseconds(answer.delayMs)}</Text>
      </> : <>
        <View style={rowStyle(language)}>
          {LABELS.map((label) => <ActionButton key={label} title={t[label]} language={language}
            variant={label === answer.expected ? 'brand' : 'soft'} onPress={() => check.label(index, label)} />)}
        </View>
        <Text accessibilityLiveRegion="polite" style={copyStyle(language, 'label')}>
          {t.labels} {complete} / {rows.length} · {t[answer.expected] ?? '—'}
        </Text>
      </>}
      <View style={rowStyle(language)}>
        <ActionButton title={t.back} language={language} variant="quiet" disabled={!index}
          onPress={() => setIndex(index - 1)} />
        <ActionButton title={t.next} language={language} variant="quiet" disabled={index === rows.length - 1}
          onPress={() => setIndex(index + 1)} />
      </View>
    </View>
    {revealed ? <CheckResults language={language} rows={rows} /> :
      <ActionButton title={t.reveal} language={language} variant="brand" disabled={complete !== rows.length}
        onPress={check.reveal} />}
  </>;
}

function Report({ check, state, language }) {
  const [confirm, setConfirm] = useState(false);
  const t = CHECK_TEXT[language];
  const { policy } = state;
  return <>
    {state.expired && <Text style={copyStyle(language)}>{t.expired}</Text>}
    {policy && <Text style={copyStyle(language, 'label')}>
      {t[policy.language]} · {t[policy.task]} · {t.level} {policy.level} · {t.band} {policy.band === 5 ? '5–7' : policy.band}
    </Text>}
    <Text style={copyStyle(language)}>{t[state.room]} · {t[state.network]}</Text>
    <Text style={copyStyle(language, 'label')}>
      {t.failures} {state.failures} · {t.interruptions} {state.interruptions}
    </Text>
    {state.rows.length ? <AttemptReview check={check} state={state} language={language} />
      : <Text style={copyStyle(language)}>{t.empty}</Text>}
    {confirm ? <>
      <ActionButton title={t.keep} language={language} variant="soft" onPress={() => setConfirm(false)} />
      <ActionButton title={t.confirm} language={language} variant="danger" onPress={check.clear} />
    </> : <ActionButton title={t.clear} language={language} variant="quiet" onPress={() => setConfirm(true)} />}
  </>;
}

function Panel({ check, language }) {
  const t = CHECK_TEXT[language];
  const state = useSyncExternalStore(check.subscribe, check.snapshot);
  // Returning via system navigation can bypass the game's exit button.
  useEffect(() => {
    if (state.phase === 'playing') check.finish();
  }, [check, state.phase]);
  return <View style={styles.card}>
    <Text style={[textStyle('labelLg', language), styles.title]}>{t.title}</Text>
    {state.phase === 'idle' ? <Setup check={check} language={language} /> :
      state.phase === 'armed' ? <>
        <Text accessibilityLiveRegion="polite" style={copyStyle(language)}>{t[state.room]} · {t.armed}</Text>
        <ActionButton title={t.cancel} language={language} variant="soft" onPress={check.clear} />
      </> : <Report check={check} state={state} language={language} />}
  </View>;
}

export default function SpeechCheckCard({ language }) {
  const check = useSpeechCheck();
  return check ? <Panel check={check} language={language} /> : null;
}

const styles = StyleSheet.create({
  copy: { color: colors.text },
  card: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.bubble, backgroundColor: colors.card },
  title: { color: colors.brandInk },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flip: { flexDirection: 'row-reverse' },
  grow: { flex: 1 },
  attempt: { borderRadius: radius.input, padding: spacing.sm, gap: spacing.sm, backgroundColor: colors.backSurface },
});
