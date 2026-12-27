import React, { useState } from 'react';
import { useChildProfile } from '../../context/ChildProfileContext';
import { ACTIVITIES, LEVELS } from '../../utils/constants';
import PracticeModes from './PracticeModes';
import { evaluateColourAnswer } from './colourAnswer';
import { colourItem, colourItemIds, orderColours } from './colourContent';
import { COLOUR_TEXT, MATCH_TEXT } from './colourText';
import ColourTouchRound from './ColourTouchRound';
import SpeechGameScreen from './SpeechGameScreen';

const CONTENT = {
  itemById: colourItem,
  itemIds: colourItemIds,
  text: COLOUR_TEXT,
  activity: ACTIVITIES.COLOUR_MATCHING,
  showTranslation: true,
  evaluateAnswer: evaluateColourAnswer,
};

const MODES = [
  { id: 'voice', testID: 'colour-voice', icon: 'microphone', tone: 'sky' },
  { id: 'touch', testID: 'colour-touch', icon: 'palette', tone: 'peach', note: 'quiet' },
];

// Choose before mounting the recorder. An explicit easy round after a break
// already has a short speech exercise and keeps its original entry path.
export default function ColourMatchingScreen({ level, itemIds, ...props }) {
  const { child } = useChildProfile();
  const [mode, setMode] = useState(itemIds ? 'voice' : null);
  const safeLevel = LEVELS.includes(level) ? level : LEVELS[0];
  const language = child?.language === 'ur' ? 'ur' : 'en';
  if (!mode) return <PracticeModes modes={MODES} text={MATCH_TEXT[language]} language={language} onSelect={setMode} {...props} />;
  if (mode === 'touch') return <ColourTouchRound child={child} language={language} level={safeLevel} {...props} />;
  const order = itemIds ? undefined : (ids, size) => orderColours(ids, size, safeLevel);
  return <SpeechGameScreen content={CONTENT} level={level === undefined ? undefined : safeLevel}
    itemIds={itemIds} orderPrompts={order} {...props} />;
}
