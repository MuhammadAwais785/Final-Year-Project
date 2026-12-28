// Only these IDs can be saved. Asset paths never come from local storage.
export const DEFAULT_SOUND = { id: 'rain', icon: 'rain', en: 'Rain', ur: 'بارش' };
export const SOUNDS = [
  DEFAULT_SOUND,
  { id: 'birds', icon: 'bird', en: 'Birds', ur: 'چڑیاں' },
  { id: 'waves', icon: 'waves', en: 'Ocean waves', ur: 'سمندر کی لہریں' },
];

export const soundById = (id) => SOUNDS.find((sound) => sound.id === id);
