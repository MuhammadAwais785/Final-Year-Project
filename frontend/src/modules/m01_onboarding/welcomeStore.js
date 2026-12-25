import AsyncStorage from '@react-native-async-storage/async-storage';

// A device preference, independent of account data. Signing out keeps it.
export const WELCOME_KEY = '@silent_screen/welcome_seen';

export async function hasSeenWelcome() {
  try {
    return (await AsyncStorage.getItem(WELCOME_KEY)) === '1';
  } catch {
    // Storage problems must never prevent signing in.
    return true;
  }
}

export async function rememberWelcome() {
  try {
    await AsyncStorage.setItem(WELCOME_KEY, '1');
  } catch {
    // Continue this visit even if the introduction may appear again on restart.
  }
}
