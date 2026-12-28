import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard } from '../../components/ParentPage';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { MAX_SKILLS, SKILLS } from './goals';
import { GOALS_TEXT } from './goalsText';

const artwork = { naming_objects: 'ball', naming_animals: 'cat', naming_food: 'apple', colours: 'palette', sounds: 'microphone' };

export default function PracticeSkillPicker({ skills, suggestions = [], language, disabled, onToggle, reviewSkill }) {
  const t = GOALS_TEXT[language];
  const label = textStyle('label', language);
  const full = skills.length >= MAX_SKILLS;
  const pictures = skills.some((skill) => skill.startsWith('naming_'));
  const colours = skills.includes('colours');
  const sounds = skills.includes('sounds');

  return <ParentCard title={t.skill} icon="bulb" iconBackground={colors.portalSun} iconColor={colors.portalGold}
    language={language} style={styles.card}>
    <Text style={[label, styles.muted]}>{t.skillHelp}</Text>
    {SKILLS.map((skill) => {
      const selected = skills.includes(skill);
      const unavailable = disabled || (full && !selected);
      const suggestion = suggestions.find((item) => item.skill === skill);
      const describe = skill === 'sounds' ? t.soundScreening : t.screening;
      const note = skill === reviewSkill
        ? (language === 'ur' ? 'حالیہ مشق کی بنیاد پر تجویز' : 'Suggested from recent practice')
        : suggestion && suggestion.named < suggestion.attempted
        ? describe(suggestion.named, suggestion.attempted) : null;
      return <Pressable key={skill} testID={`skill-${skill}`} accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled: unavailable }}
        accessibilityLabel={[t.skills[skill], t.examples[skill], note].filter(Boolean).join('. ')}
        disabled={unavailable} onPress={() => onToggle(skill)}
        style={({ pressed }) => [styles.choice, language === 'ur' && styles.reverse, selected && styles.selected,
          (pressed || unavailable) && styles.dim]}>
        <StoryPicture name={artwork[skill]} size={44} />
        <View style={styles.copy}>
          <Text style={[label, styles.name]}>{t.skills[skill]}</Text>
          <Text style={[textStyle('labelSm', language), styles.muted]}>{t.examples[skill]}</Text>
          {note && <Text style={[textStyle('labelSm', language), styles.note]}>{note}</Text>}
        </View>
        <View style={[styles.box, selected && styles.checked]}>
          {selected && <ParentIcon name="check" size={16} color={colors.card} />}
        </View>
      </Pressable>;
    })}
    {full && <Text accessibilityLiveRegion="polite" style={[label, styles.muted]}>{t.full}</Text>}
    {(pictures || colours || sounds) && <View style={[styles.tip, language === 'ur' && styles.reverse]}>
      <ParentIcon name="game" size={20} />
      <Text style={[label, styles.name, styles.copy]}>{[pictures && t.pictures, colours && t.colours, sounds && t.sounds].filter(Boolean).join(' ')}</Text>
    </View>}
  </ParentCard>;
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: touch.parent, backgroundColor: colors.card,
    borderColor: colors.authBorder, borderWidth: 1, borderRadius: radius.input },
  selected: { borderColor: colors.brand, backgroundColor: colors.authFocus },
  dim: { opacity: 0.6 },
  reverse: { flexDirection: 'row-reverse' },
  copy: { flex: 1, gap: spacing.xs },
  name: { color: colors.brandInk },
  note: { color: colors.brand },
  muted: { color: colors.welcomeBody },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 1, borderColor: colors.pinOutline,
    alignItems: 'center', justifyContent: 'center' },
  checked: { borderColor: colors.brand, backgroundColor: colors.brand },
  tip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 12,
    backgroundColor: colors.welcomeSky, borderRadius: radius.input },
});
