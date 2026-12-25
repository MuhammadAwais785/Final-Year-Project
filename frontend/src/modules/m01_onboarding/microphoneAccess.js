import { hasMicrophonePermission } from '../../utils/permissions';
import { loadConsent } from './consentStore';

// The OS grant applies to the whole app. A different child's saved choice must never unlock a game.
export async function checkChildMicrophone(childId) {
  try {
    const consent = await loadConsent(childId);
    if (consent?.audioLocalAllowed !== true) return 'consentNeeded';
    return (await hasMicrophonePermission()) === true ? 'granted' : 'phoneBlocked';
  } catch {
    return 'readFailed';
  }
}
