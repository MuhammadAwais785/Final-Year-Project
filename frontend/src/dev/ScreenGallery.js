import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChildProfileProvider, useChildProfile } from '../context/ChildProfileContext';
import { LanguageProvider } from '../context/LanguageContext';
import AvatarSettingsScreen from '../modules/m02_avatar/AvatarSettingsScreen';
import BaselineScreen from '../modules/m01_onboarding/BaselineScreen';
import ChildProfileScreen from '../modules/m01_onboarding/ChildProfileScreen';
import ConsentScreen from '../modules/m01_onboarding/ConsentScreen';
import GoalsScreen from '../modules/m01_onboarding/GoalsScreen';
import HomeScreen from '../modules/m01_onboarding/HomeScreen';
import PinScreen from '../modules/m01_onboarding/PinScreen';
import * as pinStore from '../modules/m01_onboarding/pinStore';
import ChildHomeScreen from '../modules/m03_games/ChildHomeScreen';
import ColourMatchingScreen from '../modules/m03_games/ColourMatchingScreen';
import SoundImitationScreen from '../modules/m03_games/SoundImitationScreen';
import ObjectNamingScreen from '../modules/m03_games/ObjectNamingScreen';
import RoundSummary from '../modules/m03_games/RoundSummary';
import CalmingBreakScreen from '../modules/m07_intervention/CalmingBreakScreen';
import { colors, radius, spacing, textStyle } from '../theme';

/**
 * Developer-only gallery to open each screen with sample data, for reviews and screenshots
 * before navigation is wired. Not part of the real app flow.
 * To use: in App.js, temporarily render <ScreenGallery /> instead of the app, then undo it.
 */
const ALI = { _id: 'sample-ali', name: 'Ali', age: 5, language: 'en' };
const ALI_UR = { _id: 'sample-ali-ur', name: 'علی', age: 5, language: 'ur' };

export const SCREENS = [
  { id: 'home', title: 'Home (Child Mode / Parent Portal)', render: (back) => <HomeScreen onChildMode={back} onParentPortal={back} /> },
  { id: 'pin', title: 'Parent PIN', render: (back) => <PinScreen store={pinStore} onUnlocked={back} onBack={back} onForgotPin={back} /> },
  { id: 'add-child', title: 'Add a child', render: (back) => <ChildProfileScreen onBack={back} onSaved={back} /> },
  { id: 'consent', title: 'Consent and permissions', child: ALI, render: (back) => <ConsentScreen onBack={back} onSaved={back} /> },
  { id: 'baseline', title: 'Baseline check', child: ALI, render: (back) => <BaselineScreen onBack={back} onExit={back} onComplete={back} /> },
  { id: 'home-ur', title: 'Home (Urdu)', render: (back) => <HomeScreen language="ur" onChildMode={back} onParentPortal={back} /> },
  { id: 'pin-ur', title: 'Parent PIN (Urdu)', render: (back) => <PinScreen language="ur" store={pinStore} onUnlocked={back} onBack={back} onForgotPin={back} /> },
  { id: 'add-child-ur', title: 'Add a child (Urdu)', render: (back) => <ChildProfileScreen language="ur" onBack={back} onSaved={back} /> },
  { id: 'consent-ur', title: 'Consent and permissions (Urdu)', child: ALI, render: (back) => <ConsentScreen language="ur" onBack={back} onSaved={back} /> },
  { id: 'baseline-ur', title: 'Baseline check (Urdu)', child: ALI_UR, render: (back) => <BaselineScreen language="ur" onBack={back} onExit={back} onComplete={back} /> },
  { id: 'goals-en', title: 'Goals (English)', child: ALI, render: (back) => <GoalsScreen onBack={back} onSaved={back} /> },
  { id: 'goals-ur', title: 'Goals (Urdu)', child: ALI_UR, render: (back) => <GoalsScreen language="ur" onBack={back} onSaved={back} /> },
  { id: 'avatar-en', title: 'Doctor settings (English)', child: ALI, render: (back) => <AvatarSettingsScreen onBack={back} onSaved={back} /> },
  { id: 'avatar-ur', title: 'Doctor settings (Urdu)', child: ALI_UR, render: (back) => <AvatarSettingsScreen language="ur" onBack={back} onSaved={back} /> },
  { id: 'child-home-en', title: 'Child Mode home (English)', child: ALI, render: (back) => <ChildHomeScreen stars={12} onSelectGame={back} onExit={back} /> },
  { id: 'child-home-ur', title: 'Child Mode home (Urdu)', child: ALI_UR, render: (back) => <ChildHomeScreen stars={12} onSelectGame={back} onExit={back} /> },
  { id: 'naming-en', title: 'Object naming game (English)', child: ALI, render: (back) => <ObjectNamingScreen startStars={12} onDone={back} onExit={back} /> },
  { id: 'naming-ur', title: 'Object naming game (Urdu)', child: ALI_UR, render: (back) => <ObjectNamingScreen startStars={12} onDone={back} onExit={back} /> },
  { id: 'colour-en', title: 'Colour matching game (English)', child: ALI, render: (back) => <ColourMatchingScreen startStars={12} onDone={back} onExit={back} /> },
  { id: 'colour-ur', title: 'Colour matching game (Urdu)', child: ALI_UR, render: (back) => <ColourMatchingScreen startStars={12} onDone={back} onExit={back} /> },
  { id: 'sound-en', title: 'Sound imitation game (English)', child: ALI, render: (back) => <SoundImitationScreen startStars={12} onDone={back} onExit={back} /> },
  { id: 'sound-ur', title: 'Sound imitation game (Urdu)', child: ALI_UR, render: (back) => <SoundImitationScreen startStars={12} onDone={back} onExit={back} /> },
  { id: 'naming-summary', title: 'Object naming summary', child: ALI, render: (back) => <SummarySample language="en" back={back} /> },
  { id: 'naming-milestone', title: 'Object naming summary with daily badge', child: ALI, render: (back) => <SummarySample language="en" milestone back={back} /> },
  { id: 'calm-start-en', title: 'Calming break: start (English)', child: ALI, render: (back) => <CalmingBreakScreen onDone={back} onExit={back} /> },
  { id: 'calm-start-ur', title: 'Calming break: start (Urdu)', child: ALI_UR, render: (back) => <CalmingBreakScreen onDone={back} onExit={back} /> },
  { id: 'calm-breathing', title: 'Calming break: breathing', child: ALI, render: (back) => <CalmingBreakScreen initialStep="breathing" onDone={back} onExit={back} /> },
  { id: 'calm-sounds', title: 'Calming break: soothing sounds', child: ALI, render: (back) => <CalmingBreakScreen initialStep="sounds" onDone={back} onExit={back} /> },
  { id: 'calm-ready', title: 'Calming break: ready to play', child: ALI, render: (back) => <CalmingBreakScreen initialStep="ready" onDone={back} onExit={back} /> },
];

function SummarySample({ language, milestone = false, back }) {
  return <SafeAreaView style={styles.summary}>
    <RoundSummary summary={{ stars: 10, correct: 5, practiced: 6, inconclusive: 1 }} language={language} milestone={milestone} onPlayAgain={back} onDone={back} />
  </SafeAreaView>;
}

function SampleChild({ child }) {
  const { setChild } = useChildProfile();
  useEffect(() => setChild(child || null), [child, setChild]);
  return null;
}

export default function ScreenGallery() {
  const [openId, setOpenId] = useState(null);
  const open = SCREENS.find((s) => s.id === openId);
  const back = () => setOpenId(null);

  // The language setting is shared, so the Home toggle works here too.
  return <LanguageProvider><ChildProfileProvider>
    {open
      ? <><SampleChild child={open.child} />{open.render(back)}</>
      : <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[textStyle('headlineMd'), styles.title]}>Screen gallery (dev only)</Text>
          {SCREENS.map((s) => <Pressable key={s.id} testID={`open-${s.id}`} onPress={() => setOpenId(s.id)} style={styles.item}>
            <Text style={[textStyle('labelLg'), styles.title]}>{s.title}</Text>
          </Pressable>)}
        </ScrollView>
      </SafeAreaView>}
  </ChildProfileProvider></LanguageProvider>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.sm },
  summary: { flex: 1, justifyContent: 'center', padding: spacing.screen, backgroundColor: colors.childBackground },
  title: { color: colors.text },
  item: { padding: spacing.md, borderRadius: radius.input, backgroundColor: colors.card },
});
