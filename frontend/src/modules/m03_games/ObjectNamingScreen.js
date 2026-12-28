import React from 'react';
import SpeechGameScreen from './SpeechGameScreen';
import { objectItem, objectItemIds } from './objectNamingContent';
import { ACTIVITIES, LEVELS } from '../../utils/constants';
import { NAMING_TEXT } from './objectNamingText';

const CONTENT = {
  itemById: objectItem,
  itemIds: objectItemIds,
  text: NAMING_TEXT,
  activity: ACTIVITIES.OBJECT_NAMING,
  showTranslation: true,
};

/** Object naming game (UC-11): the shared speech game with object content. */
export default function ObjectNamingScreen({ level, ...props }) {
  const safeLevel = level === undefined || LEVELS.includes(level) ? level : 1;
  return <SpeechGameScreen content={CONTENT} level={safeLevel} {...props} />;
}
