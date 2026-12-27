import React from 'react';
import { useChildProfile } from '../../context/ChildProfileContext';
import DoctorAvatar from './DoctorAvatar';
import { useAvatar } from './useAvatar';

/**
 * The Doctor as the active child sees him (UC-6, BR-9): on the background the parent chose.
 * With `showName` his chosen name is shown under him, only when one is saved. Takes the same props as DoctorAvatar.
 */
export default function ChildDoctor({ showName = false, store, language = 'en', gesture = 'idle', childId, ...props }) {
  const currentId = useChildProfile()?.child?._id;
  const avatar = useAvatar(childId ?? currentId, store);
  return <DoctorAvatar {...props} gesture={gesture} language={language} appearance={avatar.appearance} background={avatar.background}
    name={showName && avatar.name ? avatar.name : undefined} />;
}
