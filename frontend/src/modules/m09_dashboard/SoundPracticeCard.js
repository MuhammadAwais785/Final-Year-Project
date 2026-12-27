import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, spacing, textStyle } from '../../theme';
import { soundItem } from '../m03_games/soundContent';
import { REPEATED_ROUNDS } from './soundPractice';
import { Detail } from './ProgressSections';

const TEXT = {
  en: {
    title: 'Sound practice',
    note: 'Last 7 days · Rounds with a match out of completed rounds with a clear answer.',
    review: `No match in the last ${REPEATED_ROUNDS} rounds with a clear answer.`,
    support: 'Speech recognition can miss a sound. Listen together. If you’re concerned, consider speaking with a speech and language professional. This game cannot diagnose a speech difficulty.',
    choose: (word) => `Practise “${word}” next`,
    chosen: (word) => `“${word}” is ready in Child Mode → Copy the sound. Choose it for one round before switching profiles or closing the app.`,
    unavailable: 'Your selected sound is above the current level. Clear it to choose another.',
    cancel: 'Clear selection',
    more: 'Show all sounds',
    less: 'Show fewer sounds',
  },
  ur: {
    title: 'آوازوں کی مشق',
    note: 'پچھلے ۷ دن میں صاف جواب والے مکمل راؤنڈ میں سے کتنے راؤنڈ میں آواز پہچانی گئی۔',
    review: `صاف جواب والے پچھلے ${REPEATED_ROUNDS} راؤنڈ میں یہ آواز پہچانی نہیں گئی۔`,
    support: 'ایپ سے آواز پہچاننے میں غلطی ہو سکتی ہے۔ ساتھ بیٹھ کر سنیں۔ اگر آپ کو تشویش ہو تو بولنے اور زبان کے ماہر سے بات کر سکتے ہیں۔ اس کھیل سے طبی تشخیص نہیں کی جا سکتی۔',
    choose: (word) => `اگلی بار “${word}” کی مشق کریں`,
    chosen: (word) => `بچوں کے موڈ میں «آواز دہرائیں» کھولیں۔ پروفائل بدلنے یا ایپ بند کرنے سے پہلے ایک راؤنڈ کے لیے “${word}” چن سکتے ہیں۔`,
    unavailable: 'منتخب آواز موجودہ درجے سے اوپر ہے۔ دوسری آواز چننے کے لیے انتخاب ہٹائیں۔',
    cancel: 'انتخاب ہٹائیں',
    more: 'تمام آوازیں دکھائیں',
    less: 'کم آوازیں دکھائیں',
  },
};

export default function SoundPracticeCard({ data, language, focus, level }) {
  const t = TEXT[language];
  const [expanded, setExpanded] = useState(false);
  const name = (id) => soundItem(id)[focus?.language ?? language].word;
  const note = [textStyle('labelSm', language), styles.note];
  const visible = expanded ? data : data.slice(0, 4);
  const selected = focus?.target?.id;
  const available = selected && focus.eligible(selected, level);
  return <ParentCard icon="speaker" title={t.title} language={language}>
    <Text style={note}>{t.note}</Text>
    {selected && <>
      <Text accessibilityLiveRegion="polite" style={note}>{available ? t.chosen(name(selected)) : t.unavailable}</Text>
      <ActionButton variant="quiet" title={t.cancel} language={language} onPress={() => focus.select(null)} />
    </>}
    {visible.map(({ id, flagged, matched, total }) => <View key={id} style={styles.item}>
      <Detail label={name(id)} value={`${matched} / ${total}`} language={language} />
      {flagged && <Text style={note}>{t.review}</Text>}
      {flagged && selected !== id && focus?.eligible(id, level) &&
        <ActionButton testID={`focus-${id}`} variant="soft" language={language}
          title={t.choose(name(id))} onPress={() => focus.select(id)} />}
    </View>)}
    {data.length > 4 && <ActionButton variant="quiet" language={language} title={expanded ? t.less : t.more}
      onPress={() => setExpanded((value) => !value)} />}
    {data.some((row) => row.flagged) && <Text style={note}>{t.support}</Text>}
  </ParentCard>;
}

const styles = StyleSheet.create({
  note: { color: colors.welcomeBody },
  item: { gap: spacing.xs },
});
