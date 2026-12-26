import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import ParentPage, { ParentCard, ParentIntro, ProfileName } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { SETUP_TEXT } from './setupText';

const steps = [
  ['child', colors.portalSky], ['lock', colors.welcomeMint],
  ['clipboard', colors.welcomeApricot], ['target', colors.portalLilac],
];

export function SetupProgress({ number, language }) {
  const t = SETUP_TEXT[language];
  const label = t.step(number);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={t.steps[number - 1]}
    accessibilityValue={{ min: 0, max: steps.length, now: number, text: label }} style={styles.progress}>
    <Text style={[textStyle('label', language), styles.brand]}>{label}</Text>
    <View style={[styles.track, language === 'ur' && styles.reverse]}>
      {steps.map(([icon], i) => <View key={icon} style={[styles.segment, i < number && styles.active]} />)}
    </View>
  </View>;
}

export function SetupWelcome({ language, onStart, onBack }) {
  const t = SETUP_TEXT[language];
  return <ParentPage title={t.title} language={language} onBack={onBack}>
    <ParentIntro language={language} title={t.welcome} description={t.description}
      image={require('../../assets/welcome/talk.png')} />
    <ParentCard>
      {steps.map(([icon, background], i) => (
        <View key={icon} style={[styles.row, language === 'ur' && styles.reverse]}>
          <ParentIcon name={icon} background={background} />
          <View style={styles.copy}>
            <Text style={[textStyle('labelLg', language), styles.ink]}>{t.steps[i]}</Text>
            <Text style={[textStyle('label', language), styles.body]}>{t.details[i]}</Text>
          </View>
        </View>
      ))}
    </ParentCard>
    <ActionButton testID="setup-start" title={t.start} language={language} variant="brand" onPress={onStart} />
    <ActionButton testID="setup-later" title={t.pause} language={language} variant="quiet" onPress={onBack} />
  </ParentPage>;
}

export function SetupScreening({ language, name, resume, onStart, onSkip, onBack }) {
  const t = SETUP_TEXT[language];
  return <ParentPage title={t.steps[2]} language={language} onBack={onBack}>
    <SetupProgress number={3} language={language} />
    <ParentIntro language={language} image={require('../../assets/welcome/play.png')}>
      <ProfileName language={language}>{name}</ProfileName>
    </ParentIntro>
    <ParentCard icon="clipboard" title={t.screen} language={language}>
      <Text style={[textStyle('body', language), styles.body]}>{t.screeningInfo}</Text>
      <ActionButton testID="setup-screening" title={resume ? t.resumeCheck : t.startCheck}
        language={language} variant="brand" onPress={onStart} />
    </ParentCard>
    <Text style={[textStyle('label', language), styles.body]}>{t.skipInfo}</Text>
    <ActionButton testID="setup-skip" title={t.skip} language={language} variant="soft" onPress={onSkip} />
    <ActionButton testID="setup-later" title={t.pause} language={language} variant="quiet" onPress={onBack} />
  </ParentPage>;
}

export function SetupComplete({ language, name, onPlay, onDashboard, onBack }) {
  const t = SETUP_TEXT[language];
  return <ParentPage title={t.title} language={language} onBack={onBack}>
    <ParentIntro language={language} image={require('../../assets/welcome/grow.png')}>
      <ProfileName language={language}>{name}</ProfileName>
    </ParentIntro>
    <ParentCard testID="setup-complete" icon="check" iconBackground={colors.welcomeMint}
      iconColor={colors.success} title={t.complete} language={language}>
      <Text style={[textStyle('body', language), styles.body]}>{t.summary}</Text>
      <ActionButton testID="setup-play" title={t.play} language={language} variant="brand" onPress={onPlay} />
      <ActionButton testID="setup-dashboard" title={t.dashboard} language={language} variant="soft" onPress={onDashboard} />
    </ParentCard>
  </ParentPage>;
}

const styles = StyleSheet.create({
  progress: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, gap: spacing.xs },
  reverse: { flexDirection: 'row-reverse' },
  brand: { color: colors.brand },
  ink: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  track: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 6, backgroundColor: colors.portalLine, borderRadius: radius.pill },
  active: { backgroundColor: colors.brand },
});
