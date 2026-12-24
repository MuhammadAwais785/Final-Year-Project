import React from 'react';
import SpeechGameScreen from './SpeechGameScreen';
import { soundIdsForAge, soundItem, soundItemIds } from './soundContent';
import { useChildProfile } from '../../context/ChildProfileContext';
import { ACTIVITIES, LEVELS } from '../../utils/constants';
import { SOUND_TEXT } from './soundText';

const CONTENT = { itemById: soundItem, itemIds: soundItemIds, text: SOUND_TEXT, activity: ACTIVITIES.SOUND_IMITATION,
  scoreByLevel: true, // each sound is scored with its own level's threshold (BR-16)
  promptLine: (item, language, text) => `${text.ask} ${item[language].word}` }; // the Doctor says the sound to copy (FR-5)

/**
 * Sound imitation game (UC-13, BR-16): the shared speech game with sounds, syllables or words.
 * `level` (1-3) picks the set; level 1 until level locking decides otherwise.
 * The child's age leaves out sounds that come later, also in the easy round after a break (soundContent).
 */
export default function SoundImitationScreen({ level, itemIds, ...props }) {
  const { child } = useChildProfile();
  const safeLevel = LEVELS.includes(level) ? level : 1;
  return (
    <SpeechGameScreen
      content={CONTENT}
      itemIds={soundIdsForAge(itemIds ?? soundItemIds(safeLevel), child?.age)}
      level={level !== undefined ? safeLevel : undefined}
      {...props}
    />
  );
}
