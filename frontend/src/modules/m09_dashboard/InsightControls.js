import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle } from '../../theme';
import { INSIGHTS } from './insightText';
import { PRACTICE_TEXT, shortDate, shortTime } from './practiceText';
import { Detail } from './ProgressSections';

export function dateLabel(at, language) {
  return shortDate(at, language) + ' ' + new Date(at).getFullYear();
}

export function stamp(at, language) {
  return dateLabel(at, language) + ' · ' + shortTime(at);
}

export function duration(ms, language) {
  if (!Number.isFinite(ms)) return INSIGHTS[language].untimed;
  const seconds = Math.round(ms / 1000);
  return PRACTICE_TEXT[language].duration(Math.floor(seconds / 60), seconds % 60);
}

export function Caption({ language, children, strong }) {
  return <Text style={[textStyle(strong ? 'label' : 'labelSm', language), strong ? styles.ink : styles.body]}>
    {children}
  </Text>;
}

export function Choices({ options, value, onChange, language }) {
  return <View style={[styles.row, language === 'ur' && styles.reverse]}>
    {Object.entries(options).map(([key, label]) => {
      const selected = key === String(value);
      return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected }}
        onPress={() => onChange(key)} style={[styles.chip, selected && styles.active]}>
        <Text style={[textStyle('labelSm', language), styles.ink, selected && styles.light]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
}

export function RangeFilter({ days, setDays, language }) {
  const t = INSIGHTS[language];
  return <Choices language={language} value={days || 'all'} onChange={(key) => setDays(Number(key) || 0)}
    options={{ 7: t.days(7), 30: t.days(30), 90: t.days(90), all: t.lifetime }} />;
}

export function PageControls({ page, pages, onChange, language }) {
  const t = INSIGHTS[language];
  if (pages < 2) return null;
  const button = (label, index) => {
    const disabled = index < 0 || index >= pages;
    return <Pressable disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      onPress={() => onChange(index)} style={[styles.chip, disabled && styles.disabled]}>
      <Caption language={language} strong>{label}</Caption>
    </Pressable>;
  };
  return <View style={[styles.row, styles.center, language === 'ur' && styles.reverse]}>
    {button(t.previous, page - 1)}
    <Caption language={language}>{page + 1} / {pages}</Caption>
    {button(t.next, page + 1)}
  </View>;
}

export function Pages({ items, render, language, size = 5 }) {
  const [index, setIndex] = useState(0);
  const pages = Math.ceil(items.length / size);
  const page = Math.max(0, Math.min(index, pages - 1));
  return <>
    {items.slice(page * size, (page + 1) * size).map(render)}
    <PageControls language={language} page={page} pages={pages} onChange={setIndex} />
  </>;
}

export function Meter({ label, value, fraction, language }) {
  return <View style={styles.meter}>
    <Detail label={label} value={value} language={language} />
    <View style={[styles.track, language === 'ur' && styles.reverse]}>
      <View style={[styles.bar, { width: Math.round(100 * fraction) + '%' }]} />
    </View>
  </View>;
}

export function ExpandRow({ title, subtitle, language, highlight, preview, children }) {
  const [open, setOpen] = useState(false);
  return <View style={[styles.entry, highlight && styles.warning]}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={[styles.row, language === 'ur' && styles.reverse]}>
      <View style={styles.copy}>
        <Caption language={language} strong>{title}</Caption>
        <Caption language={language}>{subtitle}</Caption>
      </View>
      <Text style={styles.sign}>{open ? '−' : '+'}</Text>
    </Pressable>
    {preview}
    {open && children}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  center: { justifyContent: 'space-between' },
  reverse: { flexDirection: 'row-reverse' },
  chip: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center',
    maxWidth: '100%', borderRadius: radius.pill, backgroundColor: colors.portalSky },
  active: { backgroundColor: colors.brand },
  disabled: { opacity: 0.42 },
  light: { color: colors.card },
  ink: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  meter: { gap: spacing.xs },
  track: { flexDirection: 'row', height: 7, borderRadius: 4, backgroundColor: colors.chartTrack },
  bar: { backgroundColor: colors.chartTeal, borderRadius: 4 },
  entry: { backgroundColor: colors.authSurface, padding: spacing.sm, borderRadius: radius.input, gap: spacing.sm },
  warning: { backgroundColor: colors.welcomeApricot },
  copy: { flex: 1, minHeight: 44, justifyContent: 'center', gap: spacing.xs },
  sign: { fontSize: 22, color: colors.brand },
});
