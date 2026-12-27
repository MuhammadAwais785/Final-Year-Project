import { AppState, NativeEventEmitter, NativeModules } from 'react-native';
import { hasCameraPermission } from '../../utils/permissions';
import { loadConsent, subscribeConsent } from '../m01_onboarding/consentStore';
import { DEFAULT_SAMPLE_INTERVAL_MS } from './stressSignal';

export const MAX_SAMPLE_GAP = 900;
const STALL_MS = 8000;
let nextSession = 0;

// A session token is local to the bridge. Child identity, frames and face
// coordinates never leave their respective owners. Only the parent asks for access.
export function subscribeHeadPose(childId, { onSample, onReset, onStatus }) {
  const camera = NativeModules.AttentionCamera;
  let active = AppState.currentState === 'active';
  let closed = false;
  let revision = 0;
  let token = null;
  let events;
  let gap;
  let stall;

  function release() {
    revision += 1;
    clearTimeout(gap);
    clearTimeout(stall);
    events?.remove();
    events = undefined;
    if (token) camera.stop(token);
    token = null;
    onReset();
  }

  function fail() {
    release();
    onStatus('unavailable');
  }

  async function check() {
    if (closed) return;
    release();
    onStatus(active ? 'checking' : 'idle');
    if (!childId || !active) return;
    const run = revision;
    const current = () => !closed && active && revision === run;
    try {
      const consent = await loadConsent(childId);
      if (!current()) return;
      if (consent?.cameraAllowed !== true || consent.audioLocalAllowed !== true) {
        onStatus('parentOff');
        return;
      }
      const allowed = await hasCameraPermission();
      if (!current()) return;
      if (!allowed) { onStatus('phoneOff'); return; }
      if (!camera?.start || !camera.stop) { onStatus('updateNeeded'); return; }
      token = String(++nextSession);
      let streaming = false;
      const armStall = () => {
        clearTimeout(stall);
        stall = setTimeout(() => { if (current()) fail(); }, STALL_MS);
      };
      events = new NativeEventEmitter(camera).addListener('SilentScreenHeadPose', (sample) => {
        if (!current() || sample?.token !== token) return;
        if (sample.unavailable) { fail(); return; }
        const age = Date.now() - sample.at;
        if (!Number.isFinite(age) || age < 0 || age > MAX_SAMPLE_GAP) { onReset(); return; }
        // A fresh frame confirms capture, even when no face is in view.
        if (!streaming) {
          streaming = true;
          onStatus('on');
        }
        armStall();
        clearTimeout(gap);
        gap = setTimeout(() => { if (current()) onReset(); }, MAX_SAMPLE_GAP - age);
        onSample(sample.yaw, sample.at);
      });
      armStall();
      onStatus('starting');
      camera.start(token, DEFAULT_SAMPLE_INTERVAL_MS);
    } catch {
      if (current()) fail();
    }
  }

  const offConsent = subscribeConsent(childId, check);
  const state = AppState.addEventListener('change', (value) => {
    active = value === 'active';
    check();
  });
  check();
  return () => {
    if (closed) return;
    closed = true;
    offConsent();
    state.remove();
    release();
  };
}
