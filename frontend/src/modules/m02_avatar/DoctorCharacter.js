import React, { memo } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import layers from '../../assets/doctor/layers';
import { DEFAULT_APPEARANCE } from '../../utils/constants';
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

const Figure = memo(function Figure({ unit, gesture, speaking, appearance, onError }) {
  const pose = POSES[gesture] ?? POSES.idle;
  const { outfit, glasses, cap, stethoscope } = appearance;
  const clothing = (part) => layers[outfit === 'coat' ? part : outfit + '_' + part];
  const motion = useDoctorMotion(pose, speaking, !!gesture, unit);
  const sprite = { unit, onError };
  const raised = ['palm', 'listen', 'point'].includes(pose.arm);
  const head = [{ translateY: motion.nod }, ...joint(unit, 135, 184, motion.tilt)];
  const arm = joint(unit, 236, 271, motion.wrist, motion.reach);

  return <>
    <Layer {...sprite} art={clothing('legs')} />
    <Animated.View style={[styles.canvas, { transform: [{ translateY: motion.breath }] }]}>
      <Layer {...sprite} art={clothing('body')} />
      {stethoscope && <Layer {...sprite} art={layers.stethoscope} />}
      {raised && <Layer {...sprite} art={clothing('sleeve')} />}
      <Animated.View style={[styles.canvas, { transform: head }]}>
        <Layer {...sprite} art={layers.head} />
        <Layer {...sprite} art={layers.eyes} motion={{ opacity: motion.eyes }} />
        <Layer {...sprite} art={layers.blink} motion={{ opacity: motion.blink }} />
        {cap && clothing('cap') && <Layer {...sprite} art={clothing('cap')} />}
        {glasses && <Layer {...sprite} art={layers.glasses} />}
        {!pose.happy && <Layer {...sprite} art={layers.smile} motion={{ opacity: motion.smiling }} />}
        <Layer {...sprite} art={layers.mouth} motion={{
          opacity: pose.happy ? 1 : motion.talking, transform: [{ scaleY: motion.jaw }],
        }} />
      </Animated.View>
      <Animated.View style={[styles.canvas, { transform: arm }]}>
        <Layer {...sprite} art={clothing(pose.arm)} />
      </Animated.View>
    </Animated.View>
  </>;
});

function DoctorCharacter({ size, gesture, speaking, language, label, appearance = DEFAULT_APPEARANCE, onArtworkError }) {
  const [failedLook, setFailedLook] = React.useState(null);
  const fallback = React.useCallback(() => {
    setFailedLook(appearance);
    onArtworkError?.(appearance);
  }, [appearance, onArtworkError]);
  const unit = size / 500;
  return <View accessible accessibilityRole="image" accessibilityLabel={label} pointerEvents="none"
    style={[styles.frame, { width: Math.round(size * DOCTOR_ASPECT), height: size }]}>
    {failedLook === appearance ? <Image source={portrait} accessible={false} resizeMode="contain" style={styles.portrait} />
      : <View style={[{ width: unit * 300, height: size }, language === 'ur' && styles.mirror]}>
        <Figure unit={unit} gesture={gesture} speaking={speaking} appearance={appearance} onError={fallback} />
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
