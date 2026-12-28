import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import ChildPage from '../../components/ChildPage';
import ActionButton from '../../components/ActionButton';
import { useChildProfile } from '../../context/ChildProfileContext';
import { colors, textStyle } from '../../theme';
import { GAME_TEXT } from '../m03_games/gameText';
import { LEVEL_TEXT } from '../m03_games/levelBadgesText';
import { getPracticeHistory } from '../m03_games/sessionStore';
import { readLevel } from './nextDifficulty';

// Route params can be stale after an offline restore. Validate before any
// game, recorder or camera mounts. Only the local catalogue supplies IDs.
export default function GameLevelGate({ activity, route, navigation, children }) {
  const { child } = useChildProfile();
  const id = child?._id;
  const age = child?.age;
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    readLevel(getPracticeHistory, { _id: id, age, language }, activity).then((plan) => {
      if (live) setResult({ id, age, language, activity, plan });
    }).catch(() => { if (live) setResult({ id, age, language, activity }); });
    return () => { live = false; };
  }, [id, age, activity, language]);

  const ready = result && result.id === id && result.age === age && result.activity === activity &&
    result.language === language;
  const requested = route.params?.level;
  const plan = ready && result.plan;
  const locked = plan && requested !== undefined && !plan.unlocked.includes(requested);
  if (plan && !locked) return children(plan);
  const text = LEVEL_TEXT[language];
  return <ChildPage language={language} exitLabel={GAME_TEXT[language].exit} onExit={() => navigation.popTo('Home')}>
    {!ready && id ? <ActivityIndicator color={colors.brand} /> : <>
      <Text accessibilityLiveRegion="polite" style={[textStyle('labelLg', language), styles.message]}>
        {locked ? text.keepPlaying(plan.level) : text.unavailable}
      </Text>
      <ActionButton title={text.back} language={language} variant="play" onPress={() => navigation.popTo('ChildHome')} />
    </>}
  </ChildPage>;
}

const styles = StyleSheet.create({
  message: { color: colors.childText, textAlign: 'center' },
});
