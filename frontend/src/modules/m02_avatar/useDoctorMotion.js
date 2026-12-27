import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import { useScreenInFront } from '../../navigation/useScreenInFront';

function useMotionAllowed() {
  const inFront = useScreenInFront();
  const [active, setActive] = useState(() => !AppState.currentState || AppState.currentState === 'active');
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let pending = true;
    const preference = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      pending = false;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (pending) setReduced(value); })
      .catch(() => {}); // Stay still if the device cannot report its setting.
    const app = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => {
      pending = false;
      preference?.remove();
      app?.remove();
    };
  }, []);
  return inFront && active && !reduced;
}

// Each track owns its native animation. Changing the line must not restart
// the wave, and changing the gesture must not interrupt the speaking rhythm.
function useTimeline(duration, repeat = false, cue = null) {
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!duration) return undefined;
    const timing = Animated.timing(progress, {
      toValue: 1, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    });
    const animation = repeat ? Animated.loop(timing) : timing;
    animation.start();
    return () => {
      animation.stop();
      progress.setValue(0);
    };
  }, [progress, duration, repeat, cue]);
  return progress;
}

function track(progress, frames, fallback) {
  if (!frames) return fallback;
  return progress.interpolate({
    inputRange: frames.map((_, index) => index / (frames.length - 1)),
    outputRange: frames,
  });
}

export default function useDoctorMotion(pose, speaking, animateIdle, unit) {
  const allowed = useMotionAllowed();
  const idle = useTimeline(allowed && animateIdle ? 8400 : 0, true);
  const speech = useTimeline(allowed && speaking ? 1080 : 0, true);
  const action = useTimeline(allowed ? pose.ms : 0, false, pose);

  const { blink, breath, speechMotion } = useMemo(() => {
    // Two slow breaths and two short, unevenly spaced blinks per cycle.
    const blink = idle.interpolate({
      inputRange: [0, 0.31, 0.316, 0.326, 0.332, 0.85, 0.856, 0.866, 0.872, 1],
      outputRange: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0],
    });
    const opening = track(speech, [0, 0.98, 0.45, 0.72, 0, 0.68, 1, 0.22, 0, 0.75, 0]);
    const talking = opening.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] });
    return {
      breath: track(idle, [0, -1, -3, -4, -3, -1, 0, -1, -3, -4, -3, -1, 0].map((n) => n * unit)),
      blink,
      speechMotion: {
        talking, smiling: Animated.subtract(1, talking),
        jaw: opening.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
      },
    };
  }, [idle, speech, unit]);
  const movement = useMemo(() => {
    const closed = pose.closeEyes
      ? Animated.add(blink, track(action, pose.closeEyes)).interpolate({
        inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp',
      }) : blink;
    return {
      blink: closed, eyes: Animated.subtract(1, closed),
      tilt: track(action, pose.tilt?.map((value) => value + 'deg'), '0deg'),
      nod: track(action, pose.nod?.map((n) => n * unit), 0),
      wrist: track(action, pose.wrist?.map((value) => value + 'deg'), '0deg'),
      reach: track(action, pose.reach, 1),
    };
  }, [action, pose, unit, blink]);
  const mouth = speaking && allowed ? speechMotion : {
    talking: speaking ? 1 : 0, smiling: speaking ? 0 : 1, jaw: 1,
  };
  return { ...mouth, ...movement, breath };
}
