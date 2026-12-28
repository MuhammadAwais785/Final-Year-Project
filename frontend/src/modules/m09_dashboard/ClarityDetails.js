import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, textStyle, touch } from '../../theme';
import { colourItem } from '../m03_games/colourContent';
import { objectItem } from '../m03_games/objectNamingContent';
import { soundItem } from '../m03_games/soundContent';
import { shortDate } from './practiceText';

const PAGE_SIZE = 5;
const COPY = {
  en: {
    title: 'Clarity scores', hide: 'Hide scores', previous: 'Previous', next: 'Next', unknown: 'Practice item',
    note: 'Each available scored try is listed separately, newest first. These scores estimate how closely the answer matched the target.',
    recognized: 'Correct', partial: 'Close', incorrect: 'Try again',
  },
  ur: {
    title: 'آواز کی وضاحت کے اسکور', hide: 'اسکور چھپائیں', previous: 'پچھلے', next: 'اگلے', unknown: 'مشق',
    note: 'ہر دستیاب کوشش کا الگ اسکور ہے۔ تازہ ترین کوشش پہلے ہے۔ اسکور اندازہ ہے کہ جواب ہدف سے کتنا ملتا ہے۔',
    recognized: 'درست', partial: 'قریب', incorrect: 'مزید مشق',
  },
};

export function promptName(id, language) {
  const item = id && (objectItem(id) || colourItem(id) || soundItem(id));
  return item?.[language]?.word || id || COPY[language].unknown;
}

function time(at) {
  const date = new Date(at);
  return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
}

export default function ClarityDetails({ rows, language }) {
  const [page, setPage] = useState(null);
  if (!rows?.length) return null;
  const text = COPY[language];
  const open = page !== null;
  const last = Math.ceil(rows.length / PAGE_SIZE) - 1;
  const index = Math.min(page ?? 0, last);
  const start = index * PAGE_SIZE;
  const flip = language === 'ur' && styles.reverse;
  const label = [textStyle('label', language), styles.label];
  const button = (title, onPress, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={styles.control}>
      <Text style={[textStyle('label', language), disabled ? styles.muted : styles.link]}>{title}</Text>
    </Pressable>
  );
  return <View style={styles.details}>
    <Pressable testID="clarity-details" accessibilityRole="button" accessibilityState={{ expanded: open }}
      onPress={() => setPage(open ? null : 0)} style={styles.control}>
      <Text style={[textStyle('labelLg', language), styles.link]}>{open ? text.hide : text.title}</Text>
    </Pressable>
    {open && <>
      <Text style={[textStyle('labelSm', language), styles.muted]}>{text.note}</Text>
      {rows.slice(start, start + PAGE_SIZE).map((row, i) => (
        <View accessible key={start + i} style={[styles.row, styles.entry, flip]}>
          <View style={styles.info}>
            <Text style={label}>{promptName(row.promptId, language)}</Text>
            <Text style={[textStyle('labelSm', language), styles.muted]}>
              {shortDate(row.at, language)} · {time(row.at)} · {text[row.status]}
            </Text>
          </View>
          <Text style={[textStyle('labelLg', 'en'), styles.label]}>{Math.round(row.score)}/100</Text>
        </View>
      ))}
      {last > 0 && <View style={[styles.row, styles.wrap, flip]}>
        {button(text.previous, () => setPage(index - 1), index === 0)}
        <Text accessibilityLiveRegion="polite" style={label}>{index + 1} / {last + 1}</Text>
        {button(text.next, () => setPage(index + 1), index === last)}
      </View>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  details: { borderTopWidth: 1, borderTopColor: colors.portalLine },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  entry: { paddingVertical: spacing.sm },
  info: { flex: 1 },
  control: { minHeight: touch.parent, justifyContent: 'center' },
  reverse: { flexDirection: 'row-reverse' },
  wrap: { flexWrap: 'wrap' },
  label: { color: colors.brandInk },
  link: { color: colors.brand },
  muted: { color: colors.welcomeBody },
});
