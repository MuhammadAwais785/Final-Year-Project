import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import BackButton from '../../components/BackButton';
import { spacing } from '../../theme';
import { PIN_TEXT } from './pinText';

const badge = require('../../assets/auth/pin-lock.png');

export default function PinHeader({ onBack, language, compact, disabled = false, backID = 'pin-back' }) {
  return (
    <View style={[styles.top, compact && styles.shortTop]}>
      {onBack && (
        <View style={[styles.back, language === 'ur' && styles.backRtl]}>
          <BackButton testID={backID} onPress={onBack} language={language}
            label={PIN_TEXT[language].back} disabled={disabled} />
        </View>
      )}
      <Image testID="pin-badge" source={badge} accessible={false} fadeDuration={0}
        style={[styles.badge, compact && styles.smallBadge]} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', paddingTop: spacing.lg, paddingBottom: 12 },
  shortTop: { paddingVertical: spacing.sm },
  back: { position: 'absolute', top: spacing.sm, left: -spacing.xs, zIndex: 1 },
  backRtl: { left: 'auto', right: -spacing.xs },
  badge: { width: 100, height: 100 },
  smallBadge: { width: 76, height: 76 },
});
