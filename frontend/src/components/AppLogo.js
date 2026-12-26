import React from 'react';
import { Image } from 'react-native';

const logo = require('../assets/silent-screen.png');

// The adjacent wordmark provides the accessible name unless the logo appears alone.
export default function AppLogo({ size = 56, label }) {
  return (
    <Image
      source={logo}
      style={{ width: size, height: size }}
      accessible={Boolean(label)}
      accessibilityLabel={label}
      fadeDuration={0}
    />
  );
}
