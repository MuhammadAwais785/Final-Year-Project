import React, { memo } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import layers from '../../assets/doctor/layers';
import { POSES } from './doctorMotion';
import useDoctorMotion from './useDoctorMotion';

// The original portrait remains available if a device fails to decode a layer.
const portrait = require('../../assets/images/doctor.png');
export const DOCTOR_ASPECT = 489 / 819;

function Layer({ art, unit, motion, onError }) {
  const { x, y, width, height, source } = art;
  const Sprite = motion ? Animated.Image : Image;
  return <Sprite source={source} accessible={false} fadeDuration={0} resizeMode="stretch" onError={onError}
    style={[styles.layer, { start: x * unit, top: y * unit, width: width * unit, height: height * unit }, motion]} />;
}

// Each joint has the same 300 x 500 canvas. Move the pivot from the canvas
// centre to the anatomical joint, then restore the artwork's coordinates.
function joint(unit, x, y, rotate, scale = 1) {
  const dx = (x - 150) * unit;
  const dy = (y - 250) * unit;
  return [
    { translateX: dx }, { translateY: dy }, { rotate }, { scale },
    { translateX: -dx }, { translateY: -dy },
  ];
}

const Figure = memo(function Figure({ unit, gesture, speaking, onError }) {
  const pose = POSES[gesture] ?? POSES.idle;
  const motion = useDoctorMotion(pose, speaking, !!gesture, unit);
  const sprite = { unit, onError };
  const raised = ['palm', 'listen', 'point'].includes(pose.arm);
  const head = [{ translateY: motion.nod }, ...joint(unit, 135, 184, motion.tilt)];
  const arm = joint(unit, 236, 271, motion.wrist, motion.reach);

  return <>
    <Layer {...sprite} art={layers.legs} />
    <Animated.View style={[styles.canvas, { transform: [{ translateY: motion.breath }] }]}>
      <Layer {...sprite} art={layers.body} />
      {raised && <Layer {...sprite} art={layers.sleeve} />}
      <Animated.View style={[styles.canvas, { transform: head }]}>
        <Layer {...sprite} art={layers.head} />
        <Layer {...sprite} art={layers.eyes} motion={{ opacity: motion.eyes }} />
        <Layer {...sprite} art={layers.blink} motion={{ opacity: motion.blink }} />
        {!pose.happy && <Layer {...sprite} art={layers.smile} motion={{ opacity: motion.smiling }} />}
        <Layer {...sprite} art={layers.mouth} motion={{
          opacity: pose.happy ? 1 : motion.talking, transform: [{ scaleY: motion.jaw }],
        }} />
      </Animated.View>
      <Animated.View style={[styles.canvas, { transform: arm }]}>
        <Layer {...sprite} art={layers[pose.arm]} />
      </Animated.View>
    </Animated.View>
  </>;
});

function DoctorCharacter({ size, gesture, speaking, language, label }) {
  const [failed, setFailed] = React.useState(false);
  const fallback = React.useCallback(() => setFailed(true), []);
  const unit = size / 500;
  return <View accessible accessibilityRole="image" accessibilityLabel={label} pointerEvents="none"
    style={[styles.frame, { width: Math.round(size * DOCTOR_ASPECT), height: size }]}>
    {failed ? <Image source={portrait} accessible={false} resizeMode="contain" style={styles.portrait} />
      : <View style={[{ width: unit * 300, height: size }, language === 'ur' && styles.mirror]}>
        <Figure unit={unit} gesture={gesture} speaking={speaking} onError={fallback} />
      </View>}
  </View>;
}

export default memo(DoctorCharacter);

const styles = StyleSheet.create({
  frame: { alignSelf: 'center', alignItems: 'center', direction: 'ltr' },
  mirror: { transform: [{ scaleX: -1 }] },
  canvas: StyleSheet.absoluteFill,
  portrait: { width: '100%', height: '100%' },
  layer: { position: 'absolute' },
});
