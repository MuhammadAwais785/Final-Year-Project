import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import BackButton from '../../components/BackButton';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle } from '../../theme';
import { DAILY_STARS, MILESTONES } from '../../../../backend/src/shared/trophyPolicy';
import { Sticker } from './TrophyArt';
import { collections, stickerName, stickerSource, TROPHY_TEXT } from './trophyText';

export function TrophyLink({ language, trophies, onPress, testID }) {
  const text = TROPHY_TEXT[language];
  const count = trophies ? text.gold(trophies.goldStars) : text.unavailable;
  const rtl = language === 'ur';
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={text.title + ', ' + count}
    onPress={onPress} style={({ pressed }) => [styles.link, rtl && styles.reverse, pressed && styles.pressed]}>
    <StoryPicture name="trophy" size={50} />
    <View style={styles.fill}>
      <Text style={[textStyle('labelLg', language), styles.white]}>{text.title}</Text>
      <Text style={[textStyle('labelSm', language), styles.mint]}>{count}</Text>
    </View>
    <ParentIcon name="chevron" color={colors.card} rtl={rtl} />
  </Pressable>;
}

export default function TrophyRoom({ language, trophies, onBack }) {
  const t = TROPHY_TEXT[language];
  const rtl = language === 'ur' && styles.reverse;
  const heading = [textStyle('headlineMd', language), styles.ink];
  const label = [textStyle('label', language), styles.ink];
  const small = [textStyle('labelSm', language), styles.detail];
  const { goldStars, stickers, dailyBadges, today } = trophies;
  const progress = Math.min(today, DAILY_STARS);
  return <>
    <View style={[styles.row, rtl]}>
      <BackButton testID="close-trophy-room" language={language} label={t.back} onPress={onBack} />
      <Text accessibilityRole="header" style={[heading, styles.fill]}>{t.title}</Text>
    </View>
    <View testID="trophy-room" style={styles.hero}>
      <View style={[styles.row, rtl]}>
        <StoryPicture name="trophy" size={82} />
        <View style={styles.fill}>
          <Text style={[textStyle('headlineMd', language), styles.white]}>{t.gold(goldStars)}</Text>
          <Text style={[textStyle('label', language), styles.mint]}>{t.count(Object.keys(stickers).length)}</Text>
        </View>
      </View>
      <Text style={[textStyle('labelSm', language), styles.white]}>{t.today(progress)}</Text>
      <View style={[styles.track, rtl]} accessible accessibilityRole="progressbar"
        accessibilityLabel={t.day} accessibilityValue={{ min: 0, max: DAILY_STARS, now: progress }}>
        <View style={[styles.bar, { width: 100 * progress / DAILY_STARS + '%' }]} />
      </View>
    </View>
    <Text accessibilityRole="header" style={heading}>{t.badges}</Text>
    <View style={[styles.grid, rtl]}>
      {MILESTONES.map((target) => {
        const open = goldStars >= target;
        return <View key={target} accessible accessibilityLabel={[t.goal(target), !open && t.locked].filter(Boolean).join(', ')}
          style={[styles.badge, open && styles.earned]}>
          {open ? <StoryPicture name="star" size={38} /> : <ParentIcon name="lock" size={25} color={colors.welcomeBody} />}
          <Text style={small}>{t.goal(target)}</Text>
        </View>;
      })}
    </View>
    <Text style={label}>{t.daily} · {dailyBadges}</Text>
    <Text accessibilityRole="header" style={heading}>{t.collection}</Text>
    <Text style={[textStyle('body', language), styles.ink]}>{t.intro}</Text>
    <View style={[styles.grid, rtl]}>
      {collections.map(({ id, game, level }) => {
        const n = stickers[id] ?? 0;
        const hint = stickerSource({ game, level }, language);
        const name = stickerName(id, language);
        return <View key={id} testID={'sticker-' + id} accessible
          accessibilityLabel={hint + ', ' + (n ? name + ' × ' + n : t.locked)}
          style={[styles.card, n > 0 && styles.collected]}>
          {n ? <Sticker id={id} size={66} /> : <View style={styles.empty}>
            <ParentIcon name="lock" size={24} color={colors.welcomeBody} />
          </View>}
          {n > 0 && <Text style={[label, styles.center]}>{name} × {n}</Text>}
          <Text style={small}>{hint}</Text>
        </View>;
      })}
    </View>
  </>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  fill: { flex: 1, gap: 3 },
  ink: { color: colors.childText },
  center: { textAlign: 'center' },
  white: { color: colors.card },
  mint: { color: colors.chartMint },
  detail: { textAlign: 'center', color: colors.welcomeBody },
  link: { backgroundColor: colors.chartNight, borderRadius: radius.bubble, flexDirection: 'row',
    alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 76 },
  pressed: { opacity: 0.85 },
  hero: { backgroundColor: colors.chartNight, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  track: { height: 9, backgroundColor: colors.chartGrid, overflow: 'hidden', borderRadius: radius.pill, flexDirection: 'row' },
  bar: { backgroundColor: colors.chartMint, borderRadius: radius.pill },
  grid: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  badge: { backgroundColor: colors.exitBackground, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.input, flexGrow: 1, flexBasis: 68, gap: 6, padding: 8, minHeight: 88 },
  earned: { backgroundColor: colors.portalSun },
  card: { backgroundColor: colors.card, flexGrow: 1, flexBasis: 125, maxWidth: '49%', borderRadius: radius.bubble,
    padding: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  collected: { backgroundColor: colors.playGreen },
  empty: { width: 66, height: 66, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.portalPage, borderRadius: radius.pill },
});
