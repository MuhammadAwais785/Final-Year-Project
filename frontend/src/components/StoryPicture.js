import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

// Coordinates belong to the bundled artwork, independent of game level and prompt order.
const sheets = [
  {
    source: require('../assets/child/speech.png'), columns: 2,
    names: ['aa', 'ee', 'oo', 'listen'],
  },
  {
    source: require('../assets/child/play.png'), columns: 4,
    names: [
      'banana', 'mango', 'duck', 'bird',
      'egg', 'tree', 'star', 'trophy',
      'objects', 'palette', 'microphone', 'balloon',
      'rain', 'waves', 'moon', 'plane',
    ],
  },
  {
    source: require('../assets/child/naming-2.png'), columns: 4,
    names: [
      'rabbit', 'monkey', 'turtle', 'horse',
      'parrot', 'carrot', 'grapes', 'tomato',
      'bread', 'corn', 'bottle', 'pencil',
      'clock', 'chair', 'kite', 'shoe',
    ],
  },
  {
    source: require('../assets/child/naming-3.png'), columns: 4,
    names: [
      'butterfly', 'elephant', 'giraffe', 'crocodile',
      'penguin', 'watermelon', 'pineapple', 'strawberry',
      'cucumber', 'sandwich', 'umbrella', 'bicycle',
      'scissors', 'toothbrush', 'backpack', 'helicopter',
    ],
  },
  {
    source: require('../assets/child/naming-extra.png'), columns: 3,
    names: [
      'goat', 'peach', 'key',
      'zebra', 'pumpkin', 'ladder',
      'rhinoceros', 'cauliflower', 'microscope',
    ],
  },
  {
    source: require('../assets/images/baseline.png'), columns: 5,
    names: ['apple', 'ball', 'cat', 'dog', 'fish', 'car', 'book', 'milk', 'sun', 'house'],
  },
];

const pictures = new Map();
for (const { source, columns, names } of sheets) {
  names.forEach((name, i) => pictures.set(name, {
    source, columns, rows: names.length / columns, x: i % columns, y: Math.floor(i / columns),
  }));
}

export default function StoryPicture({ name, size, label, testID }) {
  const picture = pictures.get(name);
  if (!picture) return null;
  const { source, columns, rows, x, y } = picture;
  return <View testID={testID} accessible={!!label} accessibilityRole={label ? 'image' : undefined}
    accessibilityLabel={label} style={[styles.crop, { width: size, height: size }]}>
    <Image accessible={false} source={source} fadeDuration={0} resizeMode="stretch"
      style={[styles.sheet, { width: size * columns, height: size * rows, left: -x * size, top: -y * size }]} />
  </View>;
}

const styles = StyleSheet.create({
  crop: { overflow: 'hidden', flexShrink: 0 },
  sheet: { position: 'absolute' },
});
