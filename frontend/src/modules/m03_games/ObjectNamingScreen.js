import React from 'react';
import SpeechGameScreen from './SpeechGameScreen';
import { objectItem, objectItemIds } from './objectNamingContent';
import { ACTIVITIES, LEVELS } from '../../utils/constants';
import { NAMING_TEXT } from './objectNamingText';
import { prioritisePictures } from './practiceFocus';

const CONTENT = {
  itemById: objectItem,
  itemIds: objectItemIds,
  text: NAMING_TEXT,
  activity: ACTIVITIES.OBJECT_NAMING,
  showTranslation: true,
};

/** Object naming game (UC-11): the shared speech game with object content. */
export default function ObjectNamingScreen({ focusSkills, level, ...props }) {
  const safeLevel = level === undefined || LEVELS.includes(level) ? level : 1;
  const order = focusSkills?.length && !props.itemIds
    ? (ids, size) => prioritisePictures(ids, focusSkills, size) : undefined;
  return <SpeechGameScreen content={CONTENT} level={safeLevel} orderPrompts={order} {...props} />;
}
