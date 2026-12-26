import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Helper mode, per child, on the phone (R-02 "parent override", AD-2). Off unless a parent turns it on.
 * When on, a grown-up beside the child can count an answer the app was not sure about as right.
 */
const key = (childId) => `@silent_screen/helper/${childId}`;

/** True only when a parent turned helper mode on for this child; a missing or damaged record is off. */
export async function getHelperMode(childId) {
  if (!childId) return false;
  try {
    return JSON.parse(await AsyncStorage.getItem(key(childId))) === true;
  } catch {
    return false;
  }
}

export async function setHelperMode(childId, on) {
  if (!childId) throw new Error('A child is required.');
  await AsyncStorage.setItem(key(childId), JSON.stringify(on === true));
  return on === true;
}
