import React, { useState } from 'react';
import { useChildProfile } from '../../context/ChildProfileContext';
import { ACTIVITIES, GAME, LEVELS } from '../../utils/constants';
import { LEVEL_TEXT } from './levelBadgesText';
import { evaluateNatureAnswer } from './natureAnswer';
import { natureAudio } from '../../assets/sounds/natureAudio';
import PracticeModes from './PracticeModes';
import { practiceIds } from '../../../../backend/src/shared/practiceCatalog';
import { soundIdsForAge, soundItem, soundItemIds } from './soundContent';
import { SOUND_TEXT } from './soundText';
import SpeechGameScreen from './SpeechGameScreen';

const MODES = [
  { id: 'speech', testID: 'sound-speech', icon: 'listen', tone: 'sky' },
  { id: 'nature', testID: 'sound-nature', icon: 'duck', tone: 'mint' },
];

// Replaying stays in the chosen mode. Point to the other choice once
// that is the only place where the remaining sounds can be practised.
function modeTip(otherMode) {
  return (pending, language) => {
    if (!pending.length || !pending.every((id) => (soundItem(id)?.mode ?? 'speech') === otherMode)) return null;
    const text = SOUND_TEXT[language];
    return text.tryMode(text[otherMode]);
  };
}

const SPEECH = {
  nextTip: modeTip('nature'),
  itemById: soundItem,
  itemIds: (level = 1, age) => practiceIds(ACTIVITIES.SOUND_IMITATION, level, age)
    .filter((id) => soundItem(id).mode !== 'nature'),
  text: SOUND_TEXT,
  activity: ACTIVITIES.SOUND_IMITATION,
  showTranslation: true,
  slowReplay: true,
  speechTask: 'imitation',
  promptLine: (item, language, text) => `${text.ask} ${item[language].word}`,
};

const NATURE = {
  ...SPEECH,
  nextTip: modeTip('speech'),
  itemIds: (level) => soundItemIds(level, 'nature'),
  reference: (item) => natureAudio[item.icon],
  // Use free transcription in the child's language. Loudness alone cannot
  // identify a call, a repeated pattern or a name followed by its call.
  speechTask: 'nature',
  evaluateAnswer: evaluateNatureAnswer,
};

// Same target at a level the child has reached. Scaffold the first model, then
// remove the introductory phrase and finally ask at normal speed.
function focusedContent(base) {
  return {
    ...base,
    focused: true,
    promptLine: (item, language, text, index) => index === 1
      ? item[language].word : base.promptLine(item, language, text),
  };
}

const FOCUSED_SPEECH = focusedContent(SPEECH);
const FOCUSED_NATURE = focusedContent(NATURE);

export default function SoundImitationScreen({ level, itemIds, soundFocus, ...props }) {
  const { child } = useChildProfile();
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const [mode, setMode] = useState(null);
  const [focused, setFocused] = useState(null);
  const [focusStars, setFocusStars] = useState(0);
  const balance = (props.startStars ?? 0) + focusStars;
  const safeLevel = LEVELS.includes(level) ? level : LEVELS[0];
  if (focused) {
    const finishFocus = (stars) => {
      setFocusStars(stars - (props.startStars ?? 0));
      setFocused(null);
    };
    return <SpeechGameScreen {...props} level={focused.level} itemIds={[focused.id]}
      content={focused.mode === 'nature' ? FOCUSED_NATURE : FOCUSED_SPEECH}
      roundSize={GAME.EASY_ROUND_SIZE} onPlayAgain={finishFocus} />;
  }
  // A short round after a break already has its own list of prompts.
  const ids = itemIds && soundIdsForAge(itemIds, child?.age);
  const selected = ids ? (soundItem(ids[0])?.mode ?? 'speech') : mode;
  if (!selected) {
    const text = SOUND_TEXT[language];
    const target = soundFocus?.target;
    const choices = MODES.map((choice) => {
      const pending = props.levelPlan?.pending;
      if (!pending) return choice;
      const pool = (choice.id === 'nature' ? NATURE : SPEECH).itemIds(safeLevel, child?.age);
      const learnt = pool.filter((id) => !pending.includes(id)).length;
      return { ...choice, progress: LEVEL_TEXT[language].progress(learnt, pool.length) };
    });
    const modes = target && soundFocus.eligible(target.id, safeLevel)
      ? [{ id: 'focus', testID: 'sound-focus', icon: target.icon, tone: 'peach',
          title: text.focus(target[language].word) }, ...choices]
      : choices;
    const select = (id) => {
      if (id !== 'focus') return setMode(id);
      setFocused(target);
      soundFocus.select(null);
    };
    return <PracticeModes modes={modes} text={text} language={language} onSelect={select} {...props} />;
  }
  return <SpeechGameScreen content={selected === 'nature' ? NATURE : SPEECH} itemIds={ids}
    level={level === undefined ? undefined : safeLevel} {...props} startStars={balance} />;
}
