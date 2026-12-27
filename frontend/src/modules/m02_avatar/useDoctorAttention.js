import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { MAX_SAMPLE_GAP, subscribeHeadPose } from '../m05_vision_ai/headPoseSource';
import { createAttentionController, invitation } from './attentionController';
import { createAttentionSession } from './attentionSession';

// This hook owns only the invitation. The game retains exclusive control
// of the recorder, scoring, feedback, and whether a pause is safe.
export function useDoctorAttention({ child, enabled, receptive, voice, canSpeak, canPause, onCue, onPause }) {
  const childId = child?._id;
  // Keep the child's turn and voice interval across camera restarts,
  // rotation and short breaks. Never carry them to another profile.
  const controller = useMemo(() => childId ? createAttentionController(MAX_SAMPLE_GAP) : null, [childId]);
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
  const personalized = !!child?.name?.trim();

  useEffect(() => {
    setStatus('checking');
    setGesture(null);
    setInviting(false);
    if (!active) return undefined;
    const session = createAttentionSession({
      controller, childId, line, personalized, getGame: () => current.current,
      setGesture, setInviting,
    });
    const unsubscribe = subscribeHeadPose(childId, {
      onSample: session.onSample, onStatus: setStatus, onReset: session.interrupt,
    });
    const close = () => {
      if (controls.current?.close !== close) return;
      controls.current = null;
      session.close();
      unsubscribe();
    };
    controls.current = { dismiss: session.dismiss, interrupt: session.interrupt, close };
    return close;
  }, [active, childId, controller, landscape, line, personalized]);

  const dismiss = useCallback(() => controls.current?.dismiss(), []);
  useEffect(() => { if (!receptive) controls.current?.interrupt(); }, [receptive]);
  const turnOff = () => {
    controls.current?.close();
    disable(childId);
  };
  return {
    status: turnedOff ? 'gameOff' : active ? status : 'idle', turnOff, dismiss,
    gesture: active && receptive ? gesture : null,
    message: active && receptive && (inviting || gesture === 'attention' || gesture === 'point') ? line : null,
  };
}
