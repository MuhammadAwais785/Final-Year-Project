import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { Sticker } from '../m03_games/TrophyArt';
import { collections, stickerName, stickerSource, TROPHY_TEXT } from '../m03_games/trophyText';
import { Detail } from './ProgressSections';
import { shortDate } from './practiceText';

const PAGE_SIZE = 4;
function date(at, language) {
  return shortDate(at, language) + ' ' + new Date(at).getFullYear();
}

export default function RewardHistory({ trophies, language, retry }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const text = TROPHY_TEXT[language];
  const heading = [textStyle('label', language), styles.heading];
  const note = [textStyle('labelSm', language), styles.note];
  const rtl = language === 'ur' && styles.rtl;
  const history = trophies?.milestones ?? [];
  const more = history.length > limit;
  return <ParentCard title={text.history} icon="star" iconBackground={colors.portalSun} iconColor={colors.portalGold}
    language={language} testID="reward-history">
    {!trophies ? <ActionButton title={text.unavailable} language={language} variant="quiet" onPress={retry} /> : <>
      <View style={[styles.summary, rtl]}>
        <View style={styles.copy}>
          <Text style={[textStyle('headlineMd', language), styles.heading]}>{text.gold(trophies.goldStars)}</Text>
          <Text style={note}>{text.count(Object.keys(trophies.stickers).length)}</Text>
        </View>
        <Text style={heading}>{text.daily} · {trophies.dailyBadges}</Text>
      </View>
      {!trophies.recent.length ? <Text style={note}>{text.intro}</Text> : <>
        <Text style={heading}>{text.latest}</Text>
        {trophies.recent.map(({ sticker, at }, i) => (
          <View key={at + '-' + i} style={[styles.row, rtl]}>
            <Sticker size={40} id={sticker} />
            <View style={styles.copy}>
              <Text style={heading}>{stickerName(sticker, language)}</Text>
              <Text style={note}>{stickerSource(collections.find((item) => item.id === sticker), language)}</Text>
            </View>
            <Text style={note}>{date(at, language)}</Text>
          </View>
        ))}
      </>}
      {!!history.length && <Text style={heading}>{text.events}</Text>}
      {history.slice(0, limit).map(({ type, at, count }, i) => (
        <Detail key={at + '-' + i} language={language} label={type === 'daily' ? text.day : text.goal(count)}
          value={date(at, language)} />
      ))}
      {history.length > PAGE_SIZE && <ActionButton language={language} variant="quiet"
        title={more ? text.more : text.less} onPress={() => setLimit(more ? limit + PAGE_SIZE : PAGE_SIZE)} />}
    </>}
  </ParentCard>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', padding: spacing.md,
    gap: spacing.sm, borderRadius: radius.input, backgroundColor: colors.portalSun },
  rtl: { flexDirection: 'row-reverse' },
  copy: { flexGrow: 1, flexShrink: 1 },
  heading: { color: colors.brandInk },
  note: { color: colors.welcomeBody },
});
