import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import BackButton from '../../components/BackButton';
import { Meadow } from '../../components/ChildPage';
import { TONES } from '../../components/GameTile';
import ParentIcon from '../../components/ParentIcon';
import { starLabel } from '../../components/StarCounter';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, shadows, spacing, textStyle, touch } from '../../theme';
import { TrophyLink } from './TrophyRoom';
import { Sticker } from './TrophyArt';
import { stickerName, TROPHY_TEXT } from './trophyText';
import LevelBadges from './LevelBadges';
import { LEVEL_TEXT, levelStates } from './levelBadgesText';

const TEXT = {
  en: { title: 'My star map', back: 'Back to my games', earlier: (n) => `Earlier stars included · ${n}`,
    unavailable: 'Your stars could not load. Tap to try again.' },
  ur: { title: 'میرے ستاروں کا نقشہ', back: 'میرے کھیلوں میں واپس جائیں', earlier: (n) => `ان میں پہلے کے ${n} ستارے شامل ہیں`,
    unavailable: 'ستارے نہیں کھل سکے۔ دوبارہ کوشش کے لیے دبائیں۔' },
};

// The path joins the illustrated sides of adjacent stops. Percentage
// positions keep it connected when the child enlarges the text.
function Trail({ reverse }) {
  return <View style={styles.path} pointerEvents="none" accessible={false}>
    {Array.from({ length: 13 }, (_, i) => {
      const x = i / 12;
      const y = x + Math.sin(x * 2 * Math.PI) * 0.105;
      return <View key={i} style={[styles.dot, { left: `${(reverse ? 1 - x : x) * 100}%`, top: `${y * 100}%` }]} />;
    })}
  </View>;
}

function GameStop({ game, entry, awards, stars, language, reverse, compact, onPlay }) {
  const rtl = language === 'ur';
  const tone = TONES[game.tone];
  const title = game.title[language];
  const states = levelStates(entry?.level, entry?.unlocked);
  const summary = [title, starLabel(stars, language)];
  const collected = Object.keys(awards?.stickers || {});
  if (awards) summary.push(...collected.map((id) => stickerName(id, language)), TROPHY_TEXT[language].gold(awards.count));
  if (states.length) {
    const labels = LEVEL_TEXT[language];
    summary.push(labels.level(entry.level));
    for (const { n, locked } of states) if (locked) summary.push(labels.locked(n));
  }
  return <Pressable testID={`map-game-${game.id}`} accessibilityRole="button"
    accessibilityLabel={summary.join(rtl ? '، ' : ', ')} onPress={() => onPlay(game)}
    style={({ pressed }) => [styles.stop, { backgroundColor: tone.background }, reverse && styles.reverse,
      pressed && styles.pressed]}>
    <View style={styles.picture}><StoryPicture name={game.icon} size={compact ? 54 : 78} /></View>
    <View style={styles.body}>
      <Text style={[textStyle('labelLg', language), styles.title, { color: tone.text }]}>{title}</Text>
      <View style={[styles.details, rtl && styles.reverse]}>
        <View style={[styles.stars, rtl && styles.reverse]}>
          <StoryPicture name="star" size={24} />
          <Text style={[textStyle('label', 'en'), styles.count]}>{stars}</Text>
        </View>
      </View>
      {awards && <>
        <View style={[styles.details, rtl && styles.reverse]}>
          {collected.map((id) => <Sticker key={id} id={id} size={32} />)}
        </View>
        <Text style={[textStyle('labelSm', language), { color: tone.text }]}>{TROPHY_TEXT[language].gold(awards.count)}</Text>
      </>}
      {entry && <LevelBadges {...entry} language={language} tone={game.tone} />}
      {entry?.total > 0 && entry.mastered != null && <Text style={[textStyle('labelSm', language), { color: tone.text }]}>
        {LEVEL_TEXT[language].progress(entry.mastered, entry.total)}
      </Text>}
    </View>
    <View style={[styles.play, { backgroundColor: tone.text }]}>
      <ParentIcon name="play" size={17} color={colors.card} />
    </View>
  </Pressable>;
}

// The existing game launcher owns permissions and difficulty. No stop
// accepts a requested level, so locked pills cannot launch a harder game.
export default function ActivityMap({ trophies, onOpenRoom, games, language, total, byActivity, levels, onPlay, onBack, onRetry }) {
  const { width, fontScale } = useWindowDimensions();
  const [loading, setLoading] = useState(false);
  const retry = async () => {
    setLoading(true);
    try { await onRetry(); } finally { setLoading(false); }
  };
  const compact = width / fontScale < 350;
  const rtl = language === 'ur';
  const text = TEXT[language];
  const earlier = total - games.reduce((sum, game) => sum + (byActivity[game.id] ?? 0), 0);
  return <>
    <View style={[styles.header, rtl && styles.reverse]}>
      <BackButton testID="close-star-map" label={text.back} language={language} onPress={onBack} />
      <Text accessibilityRole="header" style={[textStyle('headlineMd', language), styles.heading]}>{text.title}</Text>
    </View>
    {onRetry ? <Pressable testID="retry-star-map" accessibilityRole="button" disabled={loading}
      accessibilityState={{ busy: loading }} onPress={retry} style={styles.retry}>
      {loading ? <ActivityIndicator color={colors.brand} /> : <ParentIcon name="retry" />}
      <Text style={[textStyle('labelLg', language), styles.title]}>{text.unavailable}</Text>
    </Pressable> : <>
      <Meadow style={[styles.banner, rtl && styles.reverse]}>
        <StoryPicture name="trophy" size={compact ? 74 : 94} />
        <View style={styles.total}>
          <Text style={[textStyle('headlineLg', language), styles.title]}>{starLabel(total, language)}</Text>
          {earlier > 0 && <Text style={[textStyle('labelSm', language), styles.title]}>{text.earlier(earlier)}</Text>}
        </View>
      </Meadow>
      {trophies !== undefined && <TrophyLink testID="map-trophy-room" trophies={trophies} language={language} onPress={onOpenRoom} />}
      <View testID="activity-map">
        {games.map((game, index) => {
          const reverse = rtl !== (index % 2 === 1);
          return <React.Fragment key={game.id}>
            <GameStop awards={trophies?.byActivity[game.id]} game={game} entry={levels?.[game.id]} stars={byActivity[game.id] ?? 0}
              language={language} reverse={reverse} compact={compact} onPlay={onPlay} />
            {index < games.length - 1 && <Trail reverse={reverse} />}
          </React.Fragment>;
        })}
      </View>
    </>}
  </>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heading: { flex: 1, color: colors.childText },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 12 },
  total: { flex: 1, backgroundColor: colors.card, padding: 12, borderRadius: radius.bubble },
  title: { color: colors.childText, textAlign: 'center' },
  stop: { ...shadows.card, minHeight: touch.childMain, borderRadius: radius.card, padding: 10,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 2, borderColor: colors.card },
  reverse: { flexDirection: 'row-reverse' },
  picture: { backgroundColor: colors.card, padding: spacing.xs, borderRadius: radius.pill },
  body: { flex: 1, alignItems: 'center', gap: spacing.xs },
  details: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: spacing.sm,
    backgroundColor: colors.card, borderRadius: radius.pill },
  count: { color: colors.onStar },
  play: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  path: { height: 30, marginHorizontal: '17%', marginVertical: spacing.xs },
  dot: { position: 'absolute', width: 6, height: 6, marginLeft: -3, marginTop: -3, borderRadius: 3, backgroundColor: colors.chartSea },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  retry: { backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.bubble,
    minHeight: touch.childMain, alignItems: 'center', gap: spacing.sm },
});
