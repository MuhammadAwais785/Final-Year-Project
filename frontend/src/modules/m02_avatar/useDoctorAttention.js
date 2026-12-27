import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { MAX_SAMPLE_GAP, subscribeHeadPose } from '../m05_vision_ai/headPoseSource';
import { createAttentionController, invitation } from './attentionController';
import { POSES } from './doctorMotion';

// This hook owns only the invitation. The game retains exclusive control
// of the recorder, scoring, feedback, and whether a pause is safe.
export function useDoctorAttention({ child, enabled, receptive, voice, canSpeak, canPause, onCue, onPause }) {
  const childId = child?._id;
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [disabledFor, disable] = useState(null);
  const [status, setStatus] = useState('checking');
  const [gesture, setGesture] = useState(null);
  const [inviting, setInviting] = useState(false);
  const controls = useRef(null);
  const current = useRef(null);
  const turnedOff = !!childId && disabledFor === childId;
  const active = !!childId && enabled && voice.inFront && !turnedOff;
  current.current = { childId, receptive: active && receptive, voice, canSpeak, canPause, onCue, onPause };
  const line = invitation(language, child?.name);

  useEffect(() => {
    setStatus('checking');
    setGesture(null);
    setInviting(false);
    if (!active) return undefined;
    const controller = createAttentionController(MAX_SAMPLE_GAP);
    let disposed = false;
    let pending = false;
    let utterance = null;
    let timer;
    const stillPlaying = () => !disposed && current.current.childId === childId && current.current.receptive;

    const dismiss = () => {
      pending = false;
      clearTimeout(timer);
      if (utterance) {
        utterance = null;
        current.current.voice.stop();
      }
      if (!disposed) {
        setInviting(false);
        setGesture(null);
      }
    };

    const speakIfSafe = () => {
      const game = current.current;
      if (!pending || !game.canSpeak() || game.voice.speaking || !game.voice.inFront) return;
      pending = false;
      const token = {};
      utterance = token;
      setInviting(true);
      game.voice.say(line, {
        soft: true, personalized: !!child?.name,
        isActive: () => stillPlaying() && utterance === token && current.current.canSpeak(),
      }).finally(() => {
        if (!disposed && utterance === token) {
          utterance = null;
          setInviting(false);
        }
      });
    };

    const interrupt = () => { controller.interrupt(); dismiss(); };
    const onSample = (yaw, at) => {
      if (!stillPlaying()) return;
      const action = controller.observe(yaw, at, current.current.canPause() && !current.current.voice.speaking);
      if (action === 'unknown') { dismiss(); return; }
      if (action === 'return') {
        dismiss();
        setGesture('nod');
        timer = setTimeout(() => setGesture(null), POSES.nod.ms);
        return;
      }
      if (action === 'pause') {
        dismiss();
        current.current.onPause();
        return;
      }
      if (action === 'wave') {
        dismiss();
        current.current.onCue?.();
        pending = true;
        setGesture('attention');
        timer = setTimeout(() => {
          if (!stillPlaying()) return;
          setGesture('point');
          timer = setTimeout(() => setGesture(null), POSES.point.ms);
        }, POSES.attention.ms);
      }
      if (action !== 'wave' && action !== 'away') pending = false;
      speakIfSafe();
    };
    const unsubscribe = subscribeHeadPose(childId, {
      onSample, onStatus: setStatus,
      onReset: interrupt,
    });
    controls.current = { interrupt, unsubscribe };
    return () => {
      disposed = true;
      controls.current = null;
      unsubscribe();
    };
  }, [active, childId, landscape, line, child?.name]);

  const dismiss = useCallback(() => controls.current?.interrupt(), []);
  // Keep the same camera and cooldown during short reward animations.
  useEffect(() => { if (!receptive) dismiss(); }, [receptive, dismiss]);
  const turnOff = () => {
    controls.current?.unsubscribe();
    disable(childId);
  };
  return {
    status: turnedOff ? 'gameOff' : active ? status : 'idle', turnOff, dismiss,
    gesture: active && receptive ? gesture : null,
    message: active && receptive && (inviting || gesture === 'attention' || gesture === 'point') ? line : null,
  };
}
