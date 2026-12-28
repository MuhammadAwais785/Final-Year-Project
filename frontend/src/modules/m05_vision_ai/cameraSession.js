import { AppState, NativeEventEmitter, NativeModules } from 'react-native';
import { loadConsent, subscribeConsent } from '../m01_onboarding/consentStore';
import { hasCameraPermission } from '../../utils/permissions';
import { DEFAULT_SAMPLE_INTERVAL_MS } from './cameraAdapter';
import { createObservationStream } from './observationStream';

let nextSession = 0;
let closeCurrent = null;

// Only a focused game may own the camera. Supersede the previous owner even
// while its permission check is pending. A late cleanup cannot stop its successor.
export function openCameraSession(childId, { onObservation, onReset, onStatus, onSummary }) {
  closeCurrent?.();
  const camera = NativeModules.AttentionCamera;
  let foreground = AppState.currentState === 'active';
  let revision = 0;
  let token = null;
  let events;
  let stream;
  let status;

  function report(next) {
    if (status === next) return;
    status = next;
    onStatus(next);
  }

  function release() {
    revision += 1;
    const previous = token;
    token = null;
    events?.remove();
    events = null;
    if (previous) camera.stop(previous);
    stream?.close();
    stream = null;
    onReset();
  }

  function fail() {
    release();
    report('unavailable');
  }

  async function check() {
    if (closeCurrent !== close) return;
    release();
    if (!foreground || !childId) { report('idle'); return; }
    const run = revision;
    const current = () => run === revision && closeCurrent === close;
    report('checking');
    try {
      const consent = await loadConsent(childId);
      if (!current()) return;
      if (consent?.cameraAllowed !== true || consent.audioLocalAllowed !== true) {
        report('parentOff');
        return;
      }
      const allowed = await hasCameraPermission();
      if (!current()) return;
      if (!allowed) { report('phoneOff'); return; }
      if (typeof camera?.start !== 'function' || typeof camera.stop !== 'function') { report('updateNeeded'); return; }
      const owner = 'attention-' + (++nextSession);
      token = owner;
      stream = createObservationStream(consent, {
        onObservation, onReset, onStatus: report, onSummary, onFailure: fail,
      });
      events = new NativeEventEmitter(camera).addListener('SilentScreenHeadPose', (event) => {
        if (token === owner && event?.token === owner) stream.receive(event);
      });
      report('starting');
      if (current()) camera.start(owner, DEFAULT_SAMPLE_INTERVAL_MS);
    } catch {
      if (current()) fail();
    }
  }

  function close() {
    if (closeCurrent !== close) return;
    closeCurrent = null;
    offConsent();
    state.remove();
    release();
    report('idle');
  }

  const offConsent = subscribeConsent(childId, check);
  const state = AppState.addEventListener('change', (stateName) => {
    foreground = stateName === 'active';
    check();
  });
  closeCurrent = close;
  check();
  return close;
}
