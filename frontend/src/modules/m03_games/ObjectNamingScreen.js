import React from 'react';
import SpeechGameScreen from './SpeechGameScreen';
import { objectItem, objectItemIds } from './objectNamingContent';
import { ACTIVITIES } from '../../utils/constants';
import { NAMING_TEXT } from './objectNamingText';
import { prioritisePictures } from './practiceFocus';

const CONTENT = { itemById: objectItem, itemIds: objectItemIds, text: NAMING_TEXT, activity: ACTIVITIES.OBJECT_NAMING };

/** Object naming game (UC-11): the shared speech game with object content. */
export default function ObjectNamingScreen({ focusSkills, ...props }) {
  const order = focusSkills?.length && !props.itemIds
    ? (ids, size) => prioritisePictures(ids, focusSkills, size) : undefined;
  return <SpeechGameScreen content={CONTENT} orderPrompts={order} {...props} />;
}
