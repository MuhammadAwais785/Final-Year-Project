import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import ActionButton from '../../../components/ActionButton';
import ParentPage, { ParentCard } from '../../../components/ParentPage';
import { useAuth } from '../../../context/AuthContext';
import { useScreenLanguage } from '../../../context/LanguageContext';
import { colors, textStyle } from '../../../theme';
import { PORTAL_TEXT } from '../../m01_onboarding/portalText';
import { channelAvailable, connectChannel } from './notificationChannel';

const copy = {
  en: {
    intro: 'If high readings continue during a guided break, this phone can show a quiet reminder to check in. Details stay behind the Parent PIN.',
    fallback: 'Saved alerts appear in the Parent Portal. Remote alerts require sharing permission and an internet connection.',
    checking: 'Checking availability…', idle: 'Set up reminders on this phone.', connect: 'Set up notifications',
    connected: 'This phone is registered for quiet reminders.', pending: 'Connecting…',
    unavailable: 'Push is not configured for this app or server. Check the Parent Portal for updates.',
    blocked: 'Notifications are off. Allow them in phone settings, then return here.',
    failed: 'Could not connect. Check your internet connection and retry.',
    settings: 'Open settings', retry: 'Retry',
  },
  ur: {
    intro: 'اگر وقفے کے دوران ریڈنگ مسلسل بلند رہے تو فون پر خاموش اطلاع آ سکتی ہے۔ تفصیل دیکھنے کے لیے والدین کا پن ضروری ہے۔',
    fallback: 'محفوظ اطلاعات والدین کے پورٹل میں ملیں گی۔ دوسرے فون پر اطلاع کے لیے معلومات شیئر کرنے کی اجازت اور انٹرنیٹ درکار ہے۔',
    checking: 'جانچ جاری ہے…', idle: 'اس فون پر اطلاعات کی ترتیب کریں۔', connect: 'اطلاعات کی ترتیب کریں',
    connected: 'یہ فون خاموش اطلاعات کے لیے رجسٹر ہو گیا ہے۔', pending: 'رابطہ ہو رہا ہے…',
    unavailable: 'ایپ یا سرور پر اطلاعات کی ترتیب باقی ہے۔ فی الحال والدین کا پورٹل دیکھیں۔',
    blocked: 'فون کی سیٹنگز میں اطلاعات کی اجازت دیں اور یہاں واپس آئیں۔',
    failed: 'رابطہ نہیں ہو سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
    settings: 'سیٹنگز کھولیں', retry: 'دوبارہ کوشش کریں',
  },
};

export default function ParentNotificationsScreen({ onBack }) {
  const language = useScreenLanguage();
  const { guardian } = useAuth();
  const id = guardian?.id;
  const title = PORTAL_TEXT[language].parentNotifications;
  const t = copy[language];
  const [status, setStatus] = useState('checking');
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  useEffect(() => {
    const request = ++generation.current;
    const current = () => request === generation.current;
    setStatus('checking');
    channelAvailable().then((available) => available
      ? connectChannel(id, language, current) : 'unavailable')
      .then((state) => { if (current()) setStatus(state); })
      .catch((error) => { if (current()) setStatus(error.code === 'blocked' ? 'blocked' : 'failed'); });
    return () => { generation.current += 1; };
  }, [id, language, retry]);

  async function setup() {
    if (status === 'blocked') {
      Linking.openSettings().catch(() => setStatus('failed'));
      return;
    }
    if (status !== 'idle') {
      setRetry((n) => n + 1);
      return;
    }
    const request = ++generation.current;
    const current = () => request === generation.current;
    setStatus('pending');
    try {
      const state = await connectChannel(id, language, current, { title, message: t.intro });
      if (current()) setStatus(state);
    } catch (error) {
      if (current()) setStatus(error.code === 'blocked' ? 'blocked' : 'failed');
    }
  }
  const label = status === 'blocked' ? t.settings : status === 'idle' ? t.connect : t.retry;
  return <ParentPage title={title} language={language} onBack={onBack}>
    <ParentCard>
      <Text style={[textStyle('body', language), styles.body]}>{t.intro}</Text>
      <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.status]}>{t[status]}</Text>
      {!['checking', 'pending', 'connected'].includes(status) &&
        <ActionButton language={language} title={label} variant="brand" onPress={setup} />}
      <Text style={[textStyle('body', language), styles.body]}>{t.fallback}</Text>
    </ParentCard>
  </ParentPage>;
}

const styles = StyleSheet.create({
  status: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
});
