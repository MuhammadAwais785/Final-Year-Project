import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { colourItem } from '../m03_games/colourContent';
import { Detail } from './ProgressSections';

const TEXT = {
  en: {
    title: 'Colour practice',
    review: 'Colours to say again · Last 7 days',
    missed: (n) => `Needed another try in ${n} ${n === 1 ? 'round' : 'rounds'}`,
    touch: 'Matched on the first tap',
    pair: (target, chosen) => `For ${target}, chose ${chosen}`,
    times: (n) => n === 1 ? 'Once' : `${n} times`,
    local: 'Touch results cover all practice on this phone. Speech goals count spoken answers only.',
    error: 'Could not read touch results from this phone.',
  },
  ur: {
    title: 'رنگوں کی مشق',
    review: 'دوبارہ بولنے کے لیے رنگ · پچھلے ۷ دن',
    missed: (n) => `${n} راؤنڈ میں دوبارہ کوشش کی`,
    touch: 'پہلی بار میں درست رنگ چنا',
    pair: (target, chosen) => `${target} کی جگہ ${chosen} چنا`,
    times: (n) => `${n} بار`,
    local: 'چھو کر ملانے کے نتائج اس فون کی تمام مشق کے ہیں۔ بولنے کے اہداف میں صرف بولے گئے جواب گنے جاتے ہیں۔',
    error: 'اس فون سے رنگ ملانے کے نتائج نہیں مل سکے۔',
  },
};

export default function ColourPracticeCard({ data: { matches, review }, language }) {
  const t = TEXT[language];
  const name = (id) => colourItem(id)[language].word;
  const note = [textStyle('labelSm', language), styles.note];
  return <ParentCard icon="game" title={t.title} language={language}>
    {review.length > 0 && <Text style={note}>{t.review}</Text>}
    {review.map(({ id, count }) =>
      <Detail key={id} label={name(id)} value={t.missed(count)} language={language} />)}
    {matches?.unavailable ? <Text style={note}>{t.error}</Text> : matches && <>
      <Detail label={t.touch} value={`${matches.firstTry} / ${matches.total}`} language={language} />
      <View style={[styles.track, language === 'ur' && styles.reverse]}>
        <View style={[styles.bar, { width: `${100 * matches.firstTry / matches.total}%` }]} />
      </View>
      {matches.confused.map(({ target, selected, count }) =>
        <Detail key={`${target}/${selected}`} label={t.pair(name(target), name(selected))}
          value={t.times(count)} language={language} />)}
      <Text style={note}>{t.local}</Text>
    </>}
  </ParentCard>;
}

const styles = StyleSheet.create({
  note: { color: colors.welcomeBody },
  track: { height: 8, backgroundColor: colors.authSurface, borderRadius: radius.pill },
  reverse: { alignItems: 'flex-end' },
  bar: { height: 8, backgroundColor: colors.chartTeal, borderRadius: radius.pill },
});
