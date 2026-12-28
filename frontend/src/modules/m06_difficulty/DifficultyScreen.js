import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentPage, { ParentCard, ParentIntro, ParentLoading, ProfileName } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import { LEVELS } from '../../utils/constants';
import PinScreen from '../m01_onboarding/PinScreen';
import { promptName } from '../m09_dashboard/progressLabels';
import { Metrics, RoundJournal, SkillOverview } from './DifficultyDetails';
import { difficultyText } from './difficultyText';
import useDifficulty from './useDifficulty';

function GamePreference({ t, entry, selection, onChange, saving }) {
  const { language } = t;
  const { activity, automaticLevel, unlocked, difficult, recent, pace } = entry;
  const rtl = language === 'ur';
  const label = [textStyle('label', language), styles.body];
  const words = difficult.slice(0, 4).map(({ id }) => promptName(id, language));
  return <ParentCard title={t.games[activity]} icon="chart" language={language}>
    <Text style={label}>{t.active} · {t.level(automaticLevel)}</Text>
    <Metrics t={t} entry={recent} pace={pace} />
    {!!words.length && <Text style={label}>{t.words} · {words.join(rtl ? '، ' : ', ')}</Text>}
    <Text style={[textStyle('label', language), styles.heading]}>{t.change}</Text>
    <View accessibilityRole="radiogroup" style={[styles.options, rtl && styles.flip]}>
      {[null, ...LEVELS].map((level) => {
        const locked = !!level && !unlocked.includes(level);
        const checked = level === (selection ?? null);
        const name = level ? t.level(level) : t.automatic;
        const disabled = locked || saving;
        return <Pressable accessibilityRole="radio" accessibilityState={{ checked, disabled }}
          accessibilityLabel={t.games[activity] + ' · ' + name + (locked ? ' · ' + t.locked : '')}
          key={level ?? 'auto'} testID={'difficulty-' + activity + '-' + (level ?? 'auto')}
          onPress={() => onChange(activity, level)} disabled={disabled}
          style={({ pressed }) => [styles.option, checked && styles.selected, (locked || pressed) && styles.dim]}>
          <Text style={[textStyle('label', language), checked ? styles.light : styles.heading]}>
            {locked ? name + ' · ' + t.locked : name}
          </Text>
        </Pressable>;
      })}
    </View>
  </ParentCard>;
}

function DifficultyEditor({ child, t, pinStore, onGoals, onBack }) {
  const editor = useDifficulty(child);
  const { snapshot, draft, phase, change, changed } = editor;
  const { language } = t;
  const saving = phase === 'saving';
  if (phase === 'pin') return <PinScreen store={pinStore} language={language} verifyOnly
    verifyHint={t.pin} onBack={editor.cancel} onUnlocked={editor.save} />;
  const page = { language, onBack, title: t.title };
  if (!snapshot) return <ParentPage {...page}>
    <ParentLoading language={language} error={phase === 'error' && t.readFailed} onRetry={editor.reload} />
  </ParentPage>;
  const body = [textStyle('body', language), styles.body];
  return <ParentPage {...page}>
    <ParentIntro icon="child" language={language}>
      <ProfileName language={language}>{child.name}</ProfileName>
      {snapshot.recommended && <Text style={[textStyle('label', language), styles.heading]}>
        {t.next} · {t.games[snapshot.recommended]}
      </Text>}
      <Text style={body}>{t.intro}</Text>
    </ParentIntro>
    <Text style={body}>{t.evidence}</Text>
    {Object.values(snapshot.plans).map((entry) => <GamePreference key={entry.activity} t={t}
      entry={entry} selection={draft[entry.activity]} onChange={change} saving={saving} />)}
    <Text style={body}>{t.note}</Text>
    <ActionButton testID="save-difficulty" language={language} variant="brand"
      title={saving ? t.saving : t.save} disabled={!pinStore || !changed || saving} onPress={editor.confirm} />
    {(phase === 'saved' || phase === 'failed') && <Text accessibilityLiveRegion="polite"
      style={[textStyle('label', language), phase === 'failed' ? styles.error : styles.heading]}>{t[phase]}</Text>}
    <SkillOverview t={t} skills={snapshot.skills} onGoals={!changed && !saving ? onGoals : undefined} />
    <RoundJournal t={t} rows={snapshot.evaluations} />
  </ParentPage>;
}

export default function DifficultyScreen(props) {
  const { child } = useChildProfile();
  const language = useScreenLanguage(props.language);
  const t = difficultyText(language);
  if (!child?._id) return <ParentPage language={language} title={t.title} onBack={props.onBack}>
    <Text style={[textStyle('body', language), styles.body]}>{t.readFailed}</Text>
  </ParentPage>;
  return <DifficultyEditor key={child._id} child={child} t={t} {...props} />;
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flip: { flexDirection: 'row-reverse' },
  option: { flexGrow: 1, flexBasis: '43%', minHeight: 48, padding: spacing.sm,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.portalSky, borderRadius: radius.input },
  selected: { backgroundColor: colors.brand },
  heading: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  light: { color: colors.onPrimary },
  error: { color: colors.error },
  dim: { opacity: 0.55 },
});
