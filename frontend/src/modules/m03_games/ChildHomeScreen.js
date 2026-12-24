import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import GameTile from '../../components/GameTile';
import HoldToExitButton from '../../components/HoldToExitButton';
import SpeechBubble from '../../components/SpeechBubble';
import StarCounter from '../../components/StarCounter';
import { useChildProfile } from '../../context/ChildProfileContext';
import { colors, fonts, radius, spacing, textStyle } from '../../theme';
import { ACTIVITIES, LEVELS, PLAY_LIMIT } from '../../utils/constants';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import { GREETING, REST } from './homeText';
import BlowBalloonScreen from './BlowBalloonScreen';
import LevelBadges from './LevelBadges';
import { levelSummary } from './levelBadgesText';
import { minutesPlayedToday, needsRest } from './playLimit';
import { getSessions } from './sessionStore';

// The three speech games (UC-11, UC-12, UC-13).
export const GAMES = [
  { id: ACTIVITIES.OBJECT_NAMING, icon: '\u{1F34E}', tone: 'sky', title: { en: 'What is this?', ur: 'یہ کیا ہے؟' } },
  { id: ACTIVITIES.COLOUR_MATCHING, icon: '\u{1F3A8}', tone: 'peach', title: { en: 'Colours', ur: 'رنگ' } },
  { id: ACTIVITIES.SOUND_IMITATION, icon: '\u{1F442}', tone: 'mint', title: { en: 'Copy the sound', ur: 'آواز دہرائیں' } },
];

// Breath-control game: opened inside this screen, so it needs no route (not a speech activity, no levels).
export const BALLOON_GAME = { id: 'blow_balloon', icon: '\u{1F388}', tone: 'peach', title: { en: 'Blow the balloon', ur: 'غبارہ پھلائیں' } };

const TEXT = {
  en: { greeting: GREETING.en, kid: 'Kid', exit: 'Grown-ups: hold to exit',
    more: `Grown-ups: hold for ${PLAY_LIMIT.EXTRA_MINUTES} more minutes`, moreHint: 'Press and hold to add play time' },
  ur: { greeting: GREETING.ur, kid: null, exit: 'والدین: باہر نکلنے کے لیے دبا کر رکھیں',
    more: `والدین: مزید ${PLAY_LIMIT.EXTRA_MINUTES} منٹ کے لیے دبا کر رکھیں`, moreHint: 'وقت بڑھانے کے لیے دبا کر رکھیں' },
};

/**
 * Child Mode home (UI-06, design: child_mode_voice_games_english / _urdu).
 * Shows the active child's name, stars, the Doctor's greeting and the three speech games and the balloon game,
 * in the child's own language (BR-3). Optional `levels` ({ [gameId]: { level, unlocked } }) adds level pills (FR-9). There is no other way out than holding the exit button.
 * After the day's play time (PLAY_LIMIT) the games give way to a rest message; a grown-up can hold a button for more time.
 * Checked only here, so a round is never cut short. The balloon game is not timed: it saves no session.
 */
export default function ChildHomeScreen({ stars = 0, onSelectGame, onExit, voice, levels, balloonProps, loadSessions = getSessions, now = Date.now }) {
  const [balloonOpen, setBalloonOpen] = useState(false);
  const [bonus, setBonus] = useState(0); // stars from the balloon game, until the parent's count catches up
  useEffect(() => setBonus(0), [stars]);
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = TEXT[language];
  const rtl = language === 'ur';
  const name = child?.name ?? '';
  const childId = child?._id;
  const [played, setPlayed] = useState({ childId: null, minutes: 0 });
  const [extra, setExtra] = useState({ childId: null, allowed: 0 }); // time a grown-up added for this child
  // `stars` and `levels` are reloaded each time the screen is shown again, so this runs after every game.
  useEffect(() => {
    if (!childId) return undefined;
    let active = true;
    loadSessions(childId)
      .then((sessions) => { if (active) setPlayed({ childId, minutes: minutesPlayedToday(sessions, now()) }); })
      .catch(() => {}); // unreadable storage must not block the games
    return () => { active = false; };
  }, [childId, stars, levels, loadSessions, now]);
  const resting = !!childId && played.childId === childId
    && needsRest(played.minutes, extra.childId === childId ? Math.max(PLAY_LIMIT.DAILY_MINUTES, extra.allowed) : undefined);
  const greeting = resting ? REST[language] : text.greeting(name);
  const { speaking, replay, stop: stopGreeting } = useDoctorLine(greeting, language, { voice }); // spoken once on arrival (FR-5)

  if (balloonOpen) {
    const close = (earned = 0) => { setBonus((b) => b + earned); setBalloonOpen(false); };
    return <BlowBalloonScreen startStars={stars + bonus} voice={voice} {...balloonProps} onDone={close} onExit={close} />;
  }

  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.topBar, rtl && styles.rowRtl]}>
        <View style={[styles.kidChip, rtl && styles.rowRtl]}>
          <View style={styles.kidFace}><Text style={styles.kidFaceIcon}>{'☺︎'}</Text></View>
          <View>
            {text.kid && <Text style={styles.kidLabel}>{text.kid.toUpperCase()}</Text>}
            <Text style={[textStyle('headlineSm', language), styles.kidName]}>{name}</Text>
          </View>
        </View>
        <StarCounter count={stars + bonus} language={language} />
      </View>

      <View style={styles.doctorArea}>
        <SpeechBubble text={greeting} language={language} variant="childTitle" onReplay={replay} />
        <ChildDoctor size={190} speaking={speaking} language={language} showName />
      </View>

      {resting ? <HoldToExitButton label={text.more} hint={text.moreHint} language={language}
        onExit={() => setExtra({ childId, allowed: played.minutes + PLAY_LIMIT.EXTRA_MINUTES })} /> : <View style={styles.tiles}>
        {GAMES.map((game) => {
          const entry = levels?.[game.id];
          const hasLevel = LEVELS.includes(entry?.level);
          return <GameTile
            key={game.id}
            testID={`game-${game.id}`}
            title={game.title[language]}
            icon={game.icon}
            tone={game.tone}
            language={language}
            badge={hasLevel ? <LevelBadges {...entry} language={language} tone={game.tone} /> : undefined}
            badgeLabel={hasLevel ? levelSummary(entry.level, language) : undefined}
            onPress={() => onSelectGame?.(game.id)}
          />;
        })}
        <GameTile
          testID={`game-${BALLOON_GAME.id}`}
          title={BALLOON_GAME.title[language]}
          icon={BALLOON_GAME.icon}
          tone={BALLOON_GAME.tone}
          language={language}
          onPress={() => { stopGreeting(); setBalloonOpen(true); }}
        />
      </View>}

      <HoldToExitButton label={text.exit} onExit={onExit} language={language} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.childBackground },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: spacing.lg, padding: spacing.screen },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowRtl: { flexDirection: 'row-reverse' },
  kidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.childChipBorder,
    backgroundColor: colors.card,
  },
  kidFace: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center' },
  kidFaceIcon: { fontSize: 18, color: colors.onPeach },
  kidLabel: { fontFamily: fonts.en[700], fontSize: 10, lineHeight: 12, letterSpacing: 1, color: colors.onPeach },
  kidName: { color: colors.childText },
  doctorArea: { alignItems: 'center', gap: spacing.md },
  tiles: { gap: spacing.md },
});
