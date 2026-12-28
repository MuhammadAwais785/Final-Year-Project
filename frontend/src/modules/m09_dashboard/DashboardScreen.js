import React, { useEffect, useState } from 'react';
import ActivityInsights from './ActivityInsights';
import MoodInsights from './MoodInsights';
import VocabularyInsights from './VocabularyInsights';
import { INSIGHTS } from './insightText';
import { Caption, Choices, stamp } from './InsightControls';
import { StyleSheet, Text, View } from 'react-native';
import ParentPage, { ParentCard } from '../../components/ParentPage';
import { ACTIVITIES } from '../../utils/constants';
import RewardHistory from './RewardHistory';
import GameLevels from './GameLevels';
import SoundPracticeCard from './SoundPracticeCard';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import { BaselineDashboardCard } from '../m01_onboarding/BaselineComparison';
import { promptName } from './ClarityDetails';
import ColourPracticeCard from './ColourPracticeCard';
import { CurrentGoals, Detail, ProgressStatus } from './ProgressSections';
import ProgressSummary from './ProgressSummary';
import BreakHistory from '../m07_intervention/alerts/BreakHistory';
import { DASHBOARD_TEXT } from './dashboardText';
import { shortDate } from './practiceText';
import useDashboardStats from './useDashboardStats';
import AttentionInsights from './AttentionInsights';
import ActionButton from '../../components/ActionButton';
import { PORTAL_TEXT } from '../m01_onboarding/portalText';

function ProgressDetails({ stats, retry, language, onOpenGoals, soundFocus }) {
  const t = DASHBOARD_TEXT[language];
  const body = [textStyle('body', language), styles.body];
  const stress = stats.stressOverview;
  const flip = language === 'ur' && styles.reverse;
  const mostHints = stats.topHintedPrompts[0]?.hints || 1;
  return (
    <>
      <CurrentGoals items={stats.goalProgress} onOpenGoals={onOpenGoals} language={language} />
      <ParentCard icon="time" iconBackground={colors.welcomeApricot} iconColor={colors.portalGold} title={t.recentHeading} language={language}>
        {stats.recentSessions.length === 0 && <Text style={body}>{INSIGHTS[language].noSpeech}</Text>}
        {stats.recentSessions.map((s, index) => (
          <View key={s.clientId} style={[styles.session, flip, index > 0 && styles.divider]}>
            <View style={styles.sessionCopy}>
              <Text style={[textStyle('label', language), styles.label]}>{t.activities[s.activity] || s.activity}</Text>
              <Text style={[textStyle('labelSm', language), styles.body]}>{t.sessionRow(s)}</Text>
            </View>
            <Text style={[textStyle('labelSm', language), styles.body]}>{shortDate(s.endedAt || s.startedAt, language)}</Text>
          </View>
        ))}
      </ParentCard>
      <RewardHistory trophies={stats.trophies} language={language} retry={retry} />
      <GameLevels entries={stats.activityLevels} language={language} promptName={promptName} />
      {stats.sounds?.length > 0 && <SoundPracticeCard data={stats.sounds} language={language} focus={soundFocus}
        level={stats.activityLevels.find((a) => a.activity === ACTIVITIES.SOUND_IMITATION)?.level} />}
      {stats.colours && <ColourPracticeCard data={stats.colours} language={language} />}
      <ParentCard icon="bulb" iconColor={colors.portalGold} iconBackground={colors.portalSun} title={t.hintsHeading} language={language}>
        {stats.topHintedPrompts.length === 0 && <Text style={body}>{t.noHints}</Text>}
        {stats.topHintedPrompts.map(({ promptId, hints }) => (
          <View key={promptId} style={styles.hint}>
            <Detail language={language} label={promptName(promptId, language)} value={t.hintCount(hints)} />
            <View style={[styles.track, flip]}>
              <View style={[styles.hintBar, { width: `${100 * hints / mostHints}%` }]} />
            </View>
          </View>
        ))}
      </ParentCard>
      {(stress.weeklyCount > 0 || stats.weeklyBreaksCount > 0) &&
        <ParentCard icon="heart" iconBackground={colors.welcomeMint} iconColor={colors.onMint} title={t.calmHeading} language={language}>
          {stress.weeklyCount > 0 && <Text style={body}>
            {t.stressRow(stress.weeklyCount, stress.latestAvgStress, stress.latestPeakStress)}
          </Text>}
          {stats.weeklyBreaksCount > 0 && <Text style={body}>{t.breaksRow(stats.weeklyBreaksCount)}</Text>}
          <Text style={[textStyle('labelSm', language), styles.note]}>{t.disclaimer}</Text>
        </ParentCard>}
    </>
  );
}

/** Parent progress dashboard for the selected child only (BR-19). */
export default function DashboardScreen({ childId, breakId, soundFocus, onBack, onOpenReports, onOpenBaseline, onOpenGoals, onOpenDifficulty, onOpenConsent, syncChild, offline = false, language: languageProp }) {
  const language = useScreenLanguage(languageProp);
  const { child, childrenList, setChild } = useChildProfile();
  const requested = childId ?? child?._id;
  const activeId = childrenList && !childrenList.some((profile) => profile._id === requested) ? null : requested;
  const selectable = !childId && childrenList?.length > 1;
  useEffect(() => {
    if (activeId && syncChild) syncChild(activeId);
  }, [activeId, syncChild]);
  const result = useDashboardStats(activeId, offline, child?._id === activeId ? child?.age : undefined);
  return (
    <DashboardView key={activeId} breakId={breakId} {...result} soundFocus={child?._id === activeId ? soundFocus : undefined} onOpenGoals={onOpenGoals} onOpenBaseline={onOpenBaseline} phase={activeId ? result.phase : 'noChild'}
      profiles={selectable ? childrenList : undefined} activeId={activeId} selectProfile={setChild}
      onOpenConsent={child?._id === activeId ? onOpenConsent : undefined}
      onOpenDifficulty={child?._id === activeId ? onOpenDifficulty : undefined}
      name={child?._id === activeId ? child?.name : undefined} language={language} onBack={onBack} onOpenReports={onOpenReports} />
  );
}

export function DashboardView({ language, profiles, selectProfile, activeId, refreshedAt, lastSync, onOpenConsent,
  breakId, soundFocus, baseline, onOpenBaseline, onOpenGoals, onOpenDifficulty, name, phase, stats, retry, onBack, onOpenReports, attention }) {
  const t = DASHBOARD_TEXT[language];
  const labels = INSIGHTS[language];
  const [section, setSection] = useState('overview');
  const latest = stats?.lastActivity;
  return (
    <ParentPage title={t.title} onBack={onBack} language={language}>
      {profiles && <Choices options={Object.fromEntries(profiles.map((p) => [p._id, p.name]))}
        language={language} value={activeId} onChange={(id) => selectProfile(profiles.find((p) => p._id === id))} />}
      <ProgressStatus phase={phase} language={language} retry={retry} />
      {stats && <>
        {!!(refreshedAt || lastSync || latest) && <Caption language={language}>
          {refreshedAt ? labels.updated : lastSync ? labels.synced : labels.saved} · {stamp(refreshedAt || lastSync || latest, language)}
        </Caption>}
        {!latest && <Caption language={language}>{t.noSessions}</Caption>}
        <Choices options={labels.tabs} value={section} onChange={setSection} language={language} />
        {!latest && !baseline?.history?.length && onOpenBaseline && <ActionButton variant="soft" language={language}
          title={labels.baseline} onPress={onOpenBaseline} />}
      </>}
      {stats && section === 'words' && <VocabularyInsights stats={stats} language={language} />}
      {stats && section === 'activity' && <>
        {stats.historyUnavailable && <>
          <Caption language={language}>{labels.incomplete}</Caption>
          <ActionButton language={language} variant="soft" title={t.retry} onPress={retry} />
        </>}
        <ActivityInsights stats={stats} language={language} />
      </>}
      {stats && section === 'mood' && <MoodInsights stats={stats} language={language}
        allowed={attention?.moodAllowed} onOpenConsent={onOpenConsent} />}
      {section === 'overview' && <>
        {stats && Boolean(latest) && <ProgressSummary stats={stats} language={language} name={name} onOpenReports={onOpenReports} />}
        <BreakHistory breakId={breakId} records={stats?.breakHistory} language={language} />
        {stats && onOpenDifficulty && <ActionButton language={language} variant="soft"
          title={PORTAL_TEXT[language].difficulty} onPress={onOpenDifficulty} />}
        <AttentionInsights data={attention} language={language} retry={retry} />
        {baseline && <BaselineDashboardCard {...baseline} language={language} onOpen={onOpenBaseline} />}
        {stats && <ProgressDetails stats={stats} retry={retry} soundFocus={soundFocus} onOpenGoals={onOpenGoals} language={language} />}
      </>}
    </ParentPage>
  );
}

const styles = StyleSheet.create({
  session: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  sessionCopy: { flexGrow: 1, flexBasis: 148, gap: spacing.xs },
  divider: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.portalLine },
  label: { color: colors.brandInk },
  hint: { gap: spacing.sm },
  track: { flexDirection: 'row', height: 6, borderRadius: radius.pill, backgroundColor: colors.authSurface },
  hintBar: { backgroundColor: colors.chartTeal, borderRadius: radius.pill },
  reverse: { flexDirection: 'row-reverse' },
  body: { color: colors.welcomeBody },
  note: { color: colors.welcomeBody, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.portalLine },
});
