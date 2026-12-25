import React from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

// One local sheet, five equal columns and two rows. Keep positions independent of task order.
const pictures = ['apple', 'ball', 'cat', 'dog', 'fish', 'car', 'book', 'milk', 'sun', 'house'];
const sheet = require('../../assets/images/baseline.png');

export default function BaselinePicture({ task }) {
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(224, width * 0.58, height * 0.26));
  const index = pictures.indexOf(task.id);
  if (index < 0) return <Text style={styles.fallback}>{task.icon}</Text>;
  return <View style={[styles.crop, { width: size, height: size }]}>
    <Image accessible={false} source={sheet} resizeMode="stretch" fadeDuration={0}
      style={[styles.sheet, { width: size * 5, height: size * 2, left: -(index % 5) * size, top: -Math.floor(index / 5) * size }]} />
  </View>;
}

const styles = StyleSheet.create({
  crop: { overflow: 'hidden', alignSelf: 'center' },
  sheet: { position: 'absolute' },
  fallback: { fontSize: 96, textAlign: 'center' },
});
