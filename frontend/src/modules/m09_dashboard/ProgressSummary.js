import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { ProfileName } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import AnswerChart from './AnswerChart';
import { DASHBOARD_TEXT } from './dashboardText';
import PracticeChart from './PracticeChart';
import { shortDate } from './practiceText';

export function ProgressHeading({ name, practice, language, stars, starLabel }) {
  const { daily } = practice;
  const dates = `${shortDate(daily[0].day, language)} – ${shortDate(daily[daily.length - 1].day, language)}`;
  return <View style={[styles.heading, language === 'ur' && styles.reverse]}>
    <View style={styles.profile}>
      <ProfileName language={language}>{name}</ProfileName>
      <Text style={[textStyle('label', language), styles.date]}>{dates}</Text>
    </View>
    <View style={styles.reward} accessible accessibilityLabel={`${starLabel} ${stars}`}>
      <Text style={[textStyle('headlineSm'), styles.count]}>{stars}</Text>
      <Text style={[textStyle('labelSm', language), styles.count]}>{starLabel}</Text>
    </View>
  </View>;
}

export default function ProgressSummary({ name, stats, language, onOpenReports }) {
  const t = DASHBOARD_TEXT[language];
  return <>
    <ProgressHeading name={name} practice={stats.practice} language={language} stars={stats.totalStars} starLabel={t.totalStars} />
    <PracticeChart practice={stats.practice} language={language} />
    <AnswerChart practice={stats.practice} clarity={stats.clarity} language={language} />
    {onOpenReports && <ActionButton testID="open-reports" variant="soft" language={language} onPress={onOpenReports}
      title={t.openReports} leading={<ParentIcon name="report" size={19} />} />}
  </>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  profile: { flexBasis: 136, flexGrow: 1, gap: spacing.xs },
  date: { color: colors.welcomeBody },
  reverse: { flexDirection: 'row-reverse' },
  reward: { backgroundColor: colors.portalSun, borderRadius: radius.input, paddingHorizontal: 14,
    paddingVertical: spacing.sm, alignItems: 'center', maxWidth: '100%' },
  count: { color: colors.onStar, textAlign: 'center' },
});
