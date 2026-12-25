import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, textStyle } from '../../theme';
import { PRACTICE_TEXT, pointLabel, tickLabel } from './practiceText';

const HEIGHT = 132;
const TOP = 12;
const LABEL_WIDTH = 40;

// A zero baseline matters for both counts and minutes. Use whole ticks for counts.
export function chartScale(peak, metric) {
  const step = metric === 'minutes' && peak > 0 && peak < 1 ? 0.25 : Math.max(1, Math.ceil(peak / 3));
  const intervals = peak > 0 ? Math.ceil(peak / step) : 2;
  return { ceiling: intervals * step, ticks: Array.from({ length: intervals + 1 }, (_, i) => i * step) };
}

function Line({ points, selected }) {
  return <>
    {points.slice(1).map(({ x, y }, i) => {
      const prev = points[i];
      const dx = x - prev.x;
      const dy = y - prev.y;
      const length = Math.hypot(dx, dy);
      return <View key={i} style={[styles.segment, {
        left: (x + prev.x - length) / 2, top: (y + prev.y) / 2 - 1.5, width: length + 1,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }]} />;
    })}
    {points.map(({ x, y }, i) => {
      const active = i === selected;
      if (!active && points.length > 14) return null;
      const size = active ? 13 : 7;
      return <View key={i} style={[styles.dot, active && styles.activeDot,
        { left: x - size / 2, top: y - size / 2, width: size, height: size }]} />;
    })}
  </>;
}

function Bars({ points, selected, slot }) {
  const width = Math.min(30, slot * 0.59);
  return points.map(({ x, y }, i) => {
    const height = TOP + HEIGHT - y;
    if (height <= 0) return null;
    return <View key={i} style={[styles.bar, selected === i && styles.activeBar,
      { width, left: x - width / 2, height, top: y }]} />;
  });
}

export default function TrendPlot({ daily, metric, language, selected, onSelect, line, empty }) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const rtl = language === 'ur';
  const t = PRACTICE_TEXT[language];
  const { ceiling, ticks } = chartScale(Math.max(...daily.map((day) => day[metric])), metric);
  const slot = width / daily.length;
  const position = (value) => TOP + HEIGHT * (1 - value / ceiling);
  const points = daily.map((day, i) => ({
    x: (rtl ? daily.length - i - 0.5 : i + 0.5) * slot, y: position(day[metric]),
  }));
  const weekday = !rtl && daily.length === 7 && slot >= 31 * fontScale;
  const labelWidth = weekday ? LABEL_WIDTH : 26;
  const minSpacing = (weekday ? 34 : 26) * Math.min(1.25, fontScale);
  const tickStep = slot > 0 ? Math.max(1, Math.ceil(minSpacing / slot)) : daily.length;
  const labelCount = Math.max(2, Math.floor((daily.length - 1) / tickStep) + 1);
  const labelled = new Set(Array.from({ length: labelCount }, (_, i) =>
    Math.round(i * (daily.length - 1) / (labelCount - 1))));
  const tickColor = line ? colors.welcomeBody : colors.chartTick;
  const setDay = (i) => onSelect(Math.max(0, Math.min(daily.length - 1, i)));
  const description = t.chartLabel(t[metric], pointLabel(daily[selected], metric, language));

  return <View style={[styles.layout, rtl && styles.reverse]}>
    <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {!empty && ticks.map((value) => (
        <Text key={value} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25} style={[textStyle('labelSm'), styles.yLabel,
          { top: position(value) - 9, color: tickColor }]}>{value}</Text>
      ))}
    </View>
    <Pressable testID={line ? 'practice-line' : 'practice-bars'} style={styles.plot}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole={empty ? 'image' : 'adjustable'} accessibilityLabel={empty ? t.noPractice : description}
      accessibilityHint={empty ? undefined : t.explore}
      accessibilityActions={empty ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => setDay(selected + (nativeEvent.actionName === 'increment' ? 1 : -1))}
      onPress={({ nativeEvent }) => {
        if (!slot || empty || !Number.isFinite(nativeEvent.locationX)) return;
        const column = Math.floor(nativeEvent.locationX / slot);
        setDay(rtl ? daily.length - 1 - column : column);
      }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {ticks.map((tick) => <View key={tick} style={[styles.grid,
          { top: position(tick), backgroundColor: line ? colors.chartTrack : colors.chartGrid }]} />)}
        {width > 0 && !empty && <>
          <View style={[styles.cursor, { left: points[selected].x - 0.5,
            backgroundColor: line ? colors.welcomeDot : colors.chartGrid }]} />
          {line ? <Line points={points} selected={selected} /> : <Bars points={points} selected={selected} slot={slot} />}
        </>}
        {width > 0 && points.map(({ x }, i) => {
          if (!labelled.has(i)) return null;
          const left = Math.max(0, Math.min(width - labelWidth, x - labelWidth / 2));
          return <Text key={i} maxFontSizeMultiplier={1.25} style={[textStyle('labelSm'), styles.xLabel,
            { left, width: labelWidth, color: !empty && i === selected ? (line ? colors.brand : colors.chartMint) : tickColor }]}>
            {tickLabel(daily[i].day, weekday)}
          </Text>;
        })}
      </View>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  layout: { flexDirection: 'row', height: HEIGHT + TOP + 34, gap: 6 },
  reverse: { flexDirection: 'row-reverse' },
  axis: { width: 34 },
  yLabel: { position: 'absolute', width: '100%', textAlign: 'center', fontVariant: ['tabular-nums'] },
  plot: { flex: 1 },
  grid: { position: 'absolute', height: 1, left: 0, right: 0 },
  cursor: { position: 'absolute', height: HEIGHT, top: TOP, width: 1 },
  xLabel: { position: 'absolute', top: HEIGHT + TOP + 9, textAlign: 'center' },
  bar: { position: 'absolute', backgroundColor: colors.chartSea, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  activeBar: { backgroundColor: colors.chartMint },
  segment: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: colors.chartTeal },
  dot: { position: 'absolute', backgroundColor: colors.card, borderColor: colors.chartTeal, borderRadius: 8, borderWidth: 2 },
  activeDot: { backgroundColor: colors.chartMint, borderWidth: 3 },
});
