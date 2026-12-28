import AsyncStorage from '../../storage/protectedStorage';
import { forgetAvatar } from '../m02_avatar/avatarStore';
import { removeColourMatches } from '../m03_games/colourMatchStore';
import { removeReports } from '../m10_reports/reportCache';
import { removeAttentionHistory } from '../m05_vision_ai/attentionStore';
import { removePreferences } from '../m06_difficulty/difficultyStore';
import { removeBreakSound } from '../m07_intervention/settings/soundPreference';
import { removeBreakHistory } from '../m07_intervention/breakStore';

// Restrict cleanup to the stores owned by a child. Account credentials, PIN,
// parent preferences, and every other child's records must remain untouched.
const childStores = ['setup', 'consent', 'goals', 'avatar', 'sessions', 'rewards', 'play_rewards',
  'stress', 'onboarding_sync_meta', 'sync_log', 'helper', 'past_goals'];
const pendingPrefix = '@silent_screen/removed_child/';

export async function removeChildData(id) {
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Invalid child ID');
  const marker = pendingPrefix + id;
  const keys = childStores.map((name) => `@silent_screen/${name}/${id}`);
  keys.push(`@silent_screen/baseline/${id}/completed`, `@silent_screen/baseline/${id}/in_progress`);
  // A crash or storage failure must not cause a second server DELETE.
  // If storage is full, still attempt to free the data.
  await AsyncStorage.setItem(marker, '1').catch(() => {});
  await forgetAvatar(id);
  await Promise.all([AsyncStorage.removeMany(keys), removeReports(id), removeColourMatches(id)]);
  await Promise.all([removeAttentionHistory(id), removePreferences(id), removeBreakSound(id), removeBreakHistory(id)]);
  await AsyncStorage.removeItem(marker);
}

export async function retryChildCleanup() {
  const keys = await AsyncStorage.getAllKeys();
  const ids = keys.filter((key) => key.startsWith(pendingPrefix)).map((key) => key.slice(pendingPrefix.length));
  await Promise.all(ids.map(removeChildData));
}
