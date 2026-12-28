import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../../components/ActionButton';
import { ParentCard } from '../../../components/ParentPage';
import { colors, spacing, textStyle } from '../../../theme';
import { soundById } from '../calmSounds';
import { activityLabel, BREAK_TEXT, displayTime } from './breakText';

function details(row, language) {
  const t = BREAK_TEXT[language];
  const result = [row.triggerType === 'manual' ? t.manual : t.auto];
  if (row.endedAt >= row.startedAt) result.push(Math.round((row.endedAt - row.startedAt) / 1000) + t.seconds);
  if (!row.completed && row.recovery !== 'persistent') result.push(t.early);
  if (Number.isInteger(row.turns) && Number.isInteger(row.stars)) result.push(t.round(row.turns, row.stars));
  const activities = [];
  if (row.breathing) activities.push(t.breathing + ' — ' + t[row.breathing]);
  if (row.media) activities.push((soundById(row.sound)?.[language] || t.media) + ' — ' + t[row.media]);
  const status = [];
  if (row.recovery) status.push(t[row.recovery]);
  if (row.localOnly) status.push(t.local);
  else if (row.synced === false && !row.acknowledgedAt) status.push(t.pending);
  else if (row.recovery === 'persistent') status.push(t[row.alertState] || t.unconfirmed);
  if (row.alertSentAt) status.push(displayTime(row.alertSentAt, language));
  if (row.acknowledgedAt && row.alertState !== 'dismissed') status.push(t.seen);
  return [result, activities, status].filter((line) => line.length).map((line) => line.join(' · ')).join('\n');
}

export default function BreakHistory({ records, language, breakId }) {
  const [limit, setLimit] = useState(3);
  if (!records?.length) return null;
  const t = BREAK_TEXT[language];
  const body = [textStyle('body', language), styles.body];
  const selected = breakId && records.find((row) => row.clientId === breakId);
  const ordered = selected ? [selected, ...records.filter((row) => row !== selected)] : records;
  return <ParentCard>
    <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.heading]}>{t.history}</Text>
    {ordered.slice(0, limit).map((row) => (
      <View key={row.clientId} style={[styles.row, row === selected && styles.selected]}>
        <Text style={[textStyle('label', language), styles.heading]}>
          {activityLabel(row.activity, language)} · {displayTime(row.startedAt, language)}
        </Text>
        <Text style={body}>{details(row, language)}</Text>
      </View>
    ))}
    {records.length > limit && <ActionButton title={t.more} language={language} variant="quiet"
      onPress={() => setLimit((value) => value + 5)} />}
    <Text style={body}>{t.note}</Text>
  </ParentCard>;
}

const styles = StyleSheet.create({
  heading: { color: colors.brandInk },
  selected: { backgroundColor: colors.welcomeApricot, paddingHorizontal: spacing.sm, borderRadius: 12 },
  body: { color: colors.welcomeBody },
  row: { paddingVertical: spacing.sm, gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.portalPage },
});
