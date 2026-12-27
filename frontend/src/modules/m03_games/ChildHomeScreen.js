import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ChildPage, { Meadow } from '../../components/ChildPage';
import GameTile from '../../components/GameTile';
import HoldToExitButton from '../../components/HoldToExitButton';
import StoryPicture from '../../components/StoryPicture';
import StarCounter from '../../components/StarCounter';
import { useChildProfile } from '../../context/ChildProfileContext';
import { colors, spacing, textStyle } from '../../theme';
import { ACTIVITIES, LEVELS, PLAY_LIMIT } from '../../utils/constants';
import { doctorGreeting, greetingPeriod } from '../m02_avatar/doctorGreeting';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import { REST } from './homeText';
import BlowBalloonScreen from './BlowBalloonScreen';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import LevelBadges from './LevelBadges';
import { levelSummary } from './levelBadgesText';
import { minutesPlayedToday, needsRest } from './playLimit';
import { getSessions } from './sessionStore';

// The three speech games (UC-11, UC-12, UC-13).
export const GAMES = [
  { id: ACTIVITIES.OBJECT_NAMING, icon: 'objects', tone: 'sky', title: { en: 'What is this?', ur: 'یہ کیا ہے؟' } },
  { id: ACTIVITIES.COLOUR_MATCHING, icon: 'palette', tone: 'peach', title: { en: 'Colours', ur: 'رنگ' } },
  { id: ACTIVITIES.SOUND_IMITATION, icon: 'microphone', tone: 'mint', title: { en: 'Copy the sound', ur: 'آواز دہرائیں' } },
];

// Breath-control game: opened inside this screen, so it needs no route (not a speech activity, no levels).
export const BALLOON_GAME = { id: 'blow_balloon', icon: 'balloon', tone: 'rose', title: { en: 'Blow the balloon', ur: 'غبارہ پھلائیں' } };

const TEXT = {
  en: { title: 'My games', exit: 'Grown-ups: hold to exit', suggested: 'Try this',
    more: `Grown-ups: hold for ${PLAY_LIMIT.EXTRA_MINUTES} more minutes`, moreHint: 'Press and hold to add play time' },
  ur: { title: 'میرے کھیل', exit: 'والدین: باہر نکلنے کے لیے دبا کر رکھیں', suggested: 'یہ کھیلیں',
    more: `والدین: مزید ${PLAY_LIMIT.EXTRA_MINUTES} منٹ کے لیے دبا کر رکھیں`, moreHint: 'وقت بڑھانے کے لیے دبا کر رکھیں' },
};

/**
 * Child Mode home (UI-06, design: child_mode_voice_games_english / _urdu).
 * Shows the active child's name, stars, the Doctor's greeting and the three speech games and the balloon game,
 * in the child's own language (BR-3). Optional `levels` ({ [gameId]: { level, unlocked } }) adds level pills (FR-9). There is no other way out than holding the exit button.
 * After the day's play time (PLAY_LIMIT) the games give way to a rest message; a grown-up can hold a button for more time.
 * Checked only here, so a round is never cut short. The balloon game is not timed: it saves no session.
 */
export default function ChildHomeScreen({ stars = 0, onSelectGame, onExit, voice, levels, focus, sessions,
  balloonProps, loadSessions = getSessions, now = Date.now }) {
  const [balloonOpen, setBalloonOpen] = useState(false);
  const [bonus, setBonus] = useState(0); // stars from the balloon game, until the parent's count catches up
  useEffect(() => setBonus(0), [stars]);
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const text = TEXT[language];
  const rtl = language === 'ur';
  const { width, height, fontScale } = useWindowDimensions();
  const single = Math.min(width, 576) / fontScale < 312 || width < 320;
  const pictureSize = Math.round(Math.min(112, width * 0.25, Math.max(76, height * 0.116)));
  // A game or a star refresh can rerender Home. Replay still belongs to this visit.
  const [period] = useState(() => greetingPeriod(now()));
  const childId = child?._id;
  const [played, setPlayed] = useState({ childId: null, minutes: 0 });
  const [extra, setExtra] = useState({ childId: null, allowed: 0 }); // time a grown-up added for this child
  // `stars` and `levels` are reloaded each time the screen is shown again, so this runs after every game.
  useEffect(() => {
    if (!childId || sessions) return undefined;
    let active = true;
    loadSessions(childId)
      .then((stored) => { if (active) setPlayed({ childId, minutes: minutesPlayedToday(stored, now()) }); })
      .catch(() => {
        if (active) setPlayed((last) => last.childId === childId ? last : { childId, minutes: 0 });
      });
    return () => { active = false; };
  }, [childId, stars, levels, sessions, loadSessions, now]);
  const minutes = sessions ? minutesPlayedToday(sessions, now()) : played.childId === childId ? played.minutes : 0;
  const resting = !!childId && needsRest(minutes,
    extra.childId === childId ? Math.max(PLAY_LIMIT.DAILY_MINUTES, extra.allowed) : undefined);
  const greeting = resting ? REST[language] : doctorGreeting(period, language, child?.name);
  // Wait for the play limit before inviting the child to play. The balloon
  // game shares this route and owns the speaker while it is open.
  const ready = !childId || sessions != null || played.childId === childId;
  const { speaking, replay, stop: stopGreeting } = useDoctorLine(
    ready && !balloonOpen ? greeting : null, language, { voice, personalized: !resting && !!child?.name },
  );

  if (balloonOpen) {
    const close = (earned = 0) => { setBonus((b) => b + earned); setBalloonOpen(false); };
    return <BlowBalloonScreen startStars={stars + bonus} voice={voice} {...balloonProps} onDone={close} onExit={close} />;
  }

  const tile = (game) => {
    const balloon = game.id === BALLOON_GAME.id;
    const entry = !balloon && levels?.[game.id];
    const hasLevel = LEVELS.includes(entry?.level);
    const suggested = !!focus?.[game.id]?.length;
    const badgeLabel = [suggested && text.suggested, hasLevel && levelSummary(entry.level, language)]
      .filter(Boolean).join(rtl ? '، ' : ', ');
    return <GameTile key={game.id} testID={`game-${game.id}`}
      title={game.title[language]} icon={game.icon} tone={game.tone} language={language}
      horizontal={single} size={pictureSize}
      badge={<>
        {suggested && <Text style={[textStyle('labelSm', language), styles.suggestion]}>{text.suggested}</Text>}
        {hasLevel && <LevelBadges {...entry} language={language} tone={game.tone} />}
      </>}
      badgeLabel={badgeLabel}
      onPress={() => {
        stopGreeting();
        if (!balloon) return onSelectGame?.(game.id);
        setBalloonOpen(true);
      }} />;
  };
  const row = [styles.row, rtl && styles.reverse];
  return <ChildPage language={language} exitLabel={text.exit} onExit={onExit}>
    <View style={row}>
      <Text accessibilityRole="header" style={[textStyle('headlineMd', language), styles.heading]}>{text.title}</Text>
      <StarCounter count={stars + bonus} language={language} />
    </View>
    <Meadow style={styles.greeting}>
      <DoctorPrompt greeting gesture={resting ? 'encourage' : 'wave'} message={greeting} language={language}
        speaking={speaking} onReplay={ready ? replay : undefined} />
    </Meadow>
    {resting ? <View style={styles.rest}>
      <StoryPicture name="moon" size={136} />
      <HoldToExitButton label={text.more} hint={text.moreHint} language={language}
        onExit={() => setExtra({ childId, allowed: minutes + PLAY_LIMIT.EXTRA_MINUTES })} />
    </View> : <View style={styles.games}>
      {single ? [...GAMES, BALLOON_GAME].map(tile) : <>
        <View style={row}>{tile(GAMES[0])}{tile(GAMES[1])}</View>
        <View style={row}>{tile(GAMES[2])}{tile(BALLOON_GAME)}</View>
      </>}
    </View>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  heading: { flex: 1, alignSelf: 'center', color: colors.childText },
  greeting: { padding: spacing.md, minHeight: 156, justifyContent: 'center' },
  rest: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  games: { gap: 12 },
  suggestion: { alignSelf: 'center', color: colors.onPrimary, backgroundColor: colors.brand,
    textAlign: 'center', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, overflow: 'hidden' },
});
