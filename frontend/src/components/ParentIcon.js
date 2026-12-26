import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from '../theme';

const icons = {
  minus: require('../assets/parent/minus.png'),
  trash: require('../assets/parent/trash.png'),
  mic: require('../assets/parent/mic.png'),
  speaker: require('../assets/parent/speaker.png'),
  camera: require('../assets/parent/camera.png'),
  retry: require('../assets/parent/retry.png'),
  skip: require('../assets/parent/skip.png'),
  pause: require('../assets/parent/pause.png'),
  share: require('../assets/parent/share.png'),
  download: require('../assets/parent/download.png'),
  child: require('../assets/parent/child.png'),
  add: require('../assets/parent/add.png'),
  check: require('../assets/parent/check.png'),
  chevron: require('../assets/parent/chevron.png'),
  chart: require('../assets/parent/chart.png'),
  report: require('../assets/parent/report.png'),
  target: require('../assets/parent/target.png'),
  clipboard: require('../assets/parent/clipboard.png'),
  doctor: require('../assets/parent/doctor.png'),
  logout: require('../assets/parent/logout.png'),
  cloud: require('../assets/parent/cloud.png'),
  game: require('../assets/parent/game.png'),
  bulb: require('../assets/parent/bulb.png'),
  heart: require('../assets/parent/heart.png'),
  time: require('../assets/parent/time.png'),
  star: require('../assets/parent/star.png'),
  account: require('../assets/auth/person.png'),
  consent: require('../assets/auth/code.png'),
  lock: require('../assets/auth/lock.png'),
  play: require('../assets/auth/play.png'),
  backspace: require('../assets/parent/backspace.png'),
};

// Decorative only. The adjacent text names the action for screen readers.
export default function ParentIcon({ name, size = 22, color = colors.brand, background, rtl = false }) {
  const icon = (
    <Image
      accessible={false}
      fadeDuration={0}
      source={icons[name]}
      style={[{ width: size, height: size, tintColor: color }, rtl && name === 'chevron' && styles.mirror]}
    />
  );
  if (!background) return icon;
  return <View style={[styles.badge, { backgroundColor: background }]}>{icon}</View>;
}

const styles = StyleSheet.create({
  badge: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mirror: { transform: [{ scaleX: -1 }] },
});
