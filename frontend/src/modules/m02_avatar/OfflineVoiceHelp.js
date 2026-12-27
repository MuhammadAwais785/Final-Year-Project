import React, { useState } from 'react';
import { Linking, Platform, Text } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { colors, textStyle } from '../../theme';
import deviceSpeech from './deviceSpeech';

const HELP = {
  en: {
    update: 'Install the latest version of the app to use offline speech on Android.',
    android: 'In Text-to-speech settings, choose Install voice data. Return here to try again.',
    ios: 'In Settings, open Accessibility and check the available spoken voices. Return here to try again.',
    open: 'Open voice installer',
    manual: 'Your phone could not open the installer. Search Settings for “Text-to-speech”.',
  },
  ur: {
    update: 'آف لائن آواز کے لیے ایپ کا نیا ورژن انسٹال کریں۔',
    android: 'فون میں متن پڑھنے کی ترتیبات سے آواز انسٹال کریں۔ پھر یہاں واپس آ کر دوبارہ سنیں۔',
    ios: 'فون کی ترتیبات میں رسائی کے اختیارات کھولیں اور دستیاب آوازیں دیکھیں۔ پھر یہاں واپس آ کر دوبارہ سنیں۔',
    open: 'آواز انسٹال کرنے کے اختیارات کھولیں',
    manual: 'فون نے انسٹالر نہیں کھولا۔ فون کی ترتیبات میں متن پڑھنے کے اختیارات تلاش کریں۔',
  },
};

// Only parent screens may open the system installer. No profile data is passed.
export default function OfflineVoiceHelp({ language, message }) {
  const [manual, setManual] = useState(false);
  const text = HELP[language];
  const android = Platform.OS === 'android';
  const update = android && !deviceSpeech?.speakOffline;
  const open = async () => {
    try { await Linking.sendIntent('android.speech.tts.engine.INSTALL_TTS_DATA'); }
    catch { setManual(true); }
  };
  const style = [textStyle('labelSm', language), { color: colors.welcomeBody, textAlign: 'center' }];
  const help = manual ? text.manual : text[Platform.OS] ?? text.ios;
  return <>
    <Text accessibilityLiveRegion="polite" style={style}>{message}</Text>
    <Text style={style}>{update ? text.update : help}</Text>
    {android && !update && !manual && <ActionButton testID="install-voice" language={language}
      title={text.open} variant="quiet" onPress={open} />}
  </>;
}
