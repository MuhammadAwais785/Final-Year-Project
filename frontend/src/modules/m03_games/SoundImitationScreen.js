import React, { useState } from 'react';
import { useChildProfile } from '../../context/ChildProfileContext';
import { ACTIVITIES, GAME, LEVELS } from '../../utils/constants';
import { evaluateNatureAnswer } from './natureAnswer';
import { natureAudio } from './natureAudio';
import PracticeModes from './PracticeModes';
import { soundIdsForAge, soundItem, soundItemIds } from './soundContent';
import { SOUND_TEXT } from './soundText';
import SpeechGameScreen from './SpeechGameScreen';

const MODES = [
  { id: 'speech', testID: 'sound-speech', icon: 'listen', tone: 'sky' },
  { id: 'nature', testID: 'sound-nature', icon: 'duck', tone: 'mint' },
];

const SPEECH = {
  itemById: soundItem,
  itemIds: (level, age) => soundIdsForAge(soundItemIds(level), age),
  text: SOUND_TEXT,
  activity: ACTIVITIES.SOUND_IMITATION,
  showTranslation: true,
  slowReplay: true,
  scoreByLevel: true,
  promptLine: (item, language, text) => `${text.ask} ${item[language].word}`,
};

const NATURE = {
  ...SPEECH,
  itemIds: (level) => soundItemIds(level, 'nature'),
  reference: (item) => natureAudio[item.icon],
  // Use free transcription in the child's language. Loudness alone cannot
  // identify a call, a repeated pattern or a name followed by its call.
  scoreByLevel: false,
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
  const [balance, setBalance] = useState(props.startStars ?? 0);
  const safeLevel = LEVELS.includes(level) ? level : LEVELS[0];
  if (focused) {
    const finishFocus = (stars) => {
      setBalance(stars);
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
    const modes = target && soundFocus.eligible(target.id, safeLevel)
      ? [{ id: 'focus', testID: 'sound-focus', icon: target.icon, tone: 'peach',
          title: text.focus(target[language].word) }, ...MODES]
      : MODES;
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
