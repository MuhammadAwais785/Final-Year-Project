import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { changePassword } from '../../api/auth';
import ActionButton from '../../components/ActionButton';
import OptionPicker from '../../components/OptionPicker';
import ScreenHeader from '../../components/ScreenHeader';
import TextField from '../../components/TextField';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { LANGUAGES } from '../../utils/constants';
import { AUTH_LIMITS } from './authText';

const ACCOUNT_TEXT = {
  en: {
    title: 'Account Settings',
    profileHeading: 'Guardian Profile',
    nameLabel: 'Full name',
    languageLabel: 'App language',
    saveProfile: 'Save Profile',
    saving: 'Saving…',
    profileSaved: 'Profile updated.',
    passwordHeading: 'Change Password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    updatePassword: 'Update Password',
    updatingPassword: 'Updating…',
    passwordSaved: 'Password updated.',
    dangerHeading: 'Delete Account',
    dangerInfo: 'Enter your password to permanently delete your account and child profiles.',
    deletePassword: 'Confirm password',
    deleteButton: 'Delete Account',
    deleting: 'Deleting…',
    errors: {
      nameInvalid: `Name must be 1–${AUTH_LIMITS.NAME_MAX_LENGTH} characters.`,
      currentRequired: 'Please enter your current password.',
      newShort: `New password must be at least ${AUTH_LIMITS.PASSWORD_MIN_LENGTH} characters.`,
      newWeak: 'Use uppercase and lowercase letters, a number, and a symbol.',
      deletePasswordRequired: 'Enter your password to confirm deletion.',
      wrongPassword: 'Incorrect password.',
      network: 'Could not reach the server. Please check your internet.',
    },
  },
  ur: {
    title: 'اکاؤنٹ کی ترتیبات',
    profileHeading: 'والدین کا پروفائل',
    nameLabel: 'پورا نام',
    languageLabel: 'ایپ کی زبان',
    saveProfile: 'پروفائل محفوظ کریں',
    saving: 'محفوظ ہو رہا ہے…',
    profileSaved: 'پروفائل اپڈیٹ ہو گیا۔',
    passwordHeading: 'پاس ورڈ تبدیل کریں',
    currentPassword: 'موجودہ پاس ورڈ',
    newPassword: 'نیا پاس ورڈ',
    updatePassword: 'پاس ورڈ اپڈیٹ کریں',
    updatingPassword: 'اپڈیٹ ہو رہا ہے…',
    passwordSaved: 'پاس ورڈ تبدیل ہو گیا۔',
    dangerHeading: 'اکاؤنٹ حذف کریں',
    dangerInfo: 'اپنا اکاؤنٹ اور بچوں کے پروفائل مستقل طور پر حذف کرنے کے لیے پاس ورڈ درج کریں۔',
    deletePassword: 'پاس ورڈ کی تصدیق',
    deleteButton: 'اکاؤنٹ حذف کریں',
    deleting: 'حذف ہو رہا ہے…',
    errors: {
      nameInvalid: `نام 1 سے ${AUTH_LIMITS.NAME_MAX_LENGTH} حروف کا ہونا چاہیے۔`,
      currentRequired: 'براہ کرم موجودہ پاس ورڈ درج کریں۔',
      newShort: `نیا پاس ورڈ کم از کم ${AUTH_LIMITS.PASSWORD_MIN_LENGTH} حروف کا ہونا چاہیے۔`,
      newWeak: 'پاس ورڈ میں بڑے اور چھوٹے حروف، ایک نمبر اور ایک علامت شامل کریں۔',
      deletePasswordRequired: 'حذف کرنے کی تصدیق کے لیے پاس ورڈ درج کریں۔',
      wrongPassword: 'پاس ورڈ غلط ہے۔',
      network: 'سرور سے رابطہ نہیں ہو سکا۔ انٹرنیٹ چیک کریں۔',
    },
  },
};

/**
 * Guardian account management screen (UI-8, DESIGN.md).
 * Connects to PATCH /api/auth/me, POST /api/auth/change-password, and DELETE /api/auth/me.
 */
export default function AccountSettingsScreen({ onBack, onAccountDeleted, language: languageProp }) {
  const lang = useScreenLanguage(languageProp);
  const { setLanguage } = useLanguage();
  const t = ACCOUNT_TEXT[lang];
  const { guardian, updateProfile, deleteAccount, refreshToken } = useAuth();

  const [name, setName] = useState(guardian?.name || '');
  const [preferredLang, setPreferredLang] = useState(guardian?.language || lang);
  const [profileStatus, setProfileStatus] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const busyRef = useRef(false);

  const handleSaveProfile = async () => {
    if (busyRef.current) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > AUTH_LIMITS.NAME_MAX_LENGTH) {
      setProfileStatus({ ok: false, text: t.errors.nameInvalid });
      return;
    }

    busyRef.current = true;
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      await updateProfile({ name: trimmed, language: preferredLang });
      setLanguage(preferredLang);
      setProfileStatus({ ok: true, text: t.profileSaved });
    } catch {
      setProfileStatus({ ok: false, text: t.errors.network });
    } finally {
      busyRef.current = false;
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (busyRef.current) return;
    if (!currentPassword) {
      setPasswordStatus({ ok: false, text: t.errors.currentRequired });
      return;
    }
    if (newPassword.length < AUTH_LIMITS.PASSWORD_MIN_LENGTH) {
      setPasswordStatus({ ok: false, text: t.errors.newShort });
      return;
    }
    if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      setPasswordStatus({ ok: false, text: t.errors.newWeak });
      return;
    }

    busyRef.current = true;
    setSavingPassword(true);
    setPasswordStatus(null);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      if (res?.data?.token) refreshToken?.(res.data.token);
      setCurrentPassword('');
      setNewPassword('');
      setPasswordStatus({ ok: true, text: t.passwordSaved });
    } catch (error) {
      setPasswordStatus({
        ok: false,
        text: error?.response?.status === 401
          ? t.errors.wrongPassword
          : (error?.response?.status === 400 ? error.response?.data?.message : t.errors.network),
      });
    } finally {
      busyRef.current = false;
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (busyRef.current) return;
    if (!deletePassword) {
      setDeleteError(t.errors.deletePasswordRequired);
      return;
    }

    busyRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(deletePassword);
      onAccountDeleted?.();
    } catch (error) {
      setDeleteError(error?.response?.status === 401 ? t.errors.wrongPassword : t.errors.network);
    } finally {
      busyRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={t.title} onBack={onBack} language={lang} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={[textStyle('headlineSm', lang), styles.heading]}>{t.profileHeading}</Text>
          <TextField
            testID="account-name"
            label={t.nameLabel}
            value={name}
            onChangeText={(v) => { setName(v); setProfileStatus(null); }}
            language={lang}
          />
          <OptionPicker
            label={t.languageLabel}
            options={[
              { label: 'English', value: LANGUAGES.ENGLISH, language: LANGUAGES.ENGLISH },
              { label: 'اردو', value: LANGUAGES.URDU, language: LANGUAGES.URDU },
            ]}
            value={preferredLang}
            onChange={(v) => { setPreferredLang(v); setProfileStatus(null); }}
            language={lang}
          />
          {profileStatus && (
            <Text style={[textStyle('label', lang), profileStatus.ok ? styles.success : styles.error]}>
              {profileStatus.text}
            </Text>
          )}
          <ActionButton
            testID="save-account-profile"
            title={savingProfile ? t.saving : t.saveProfile}
            disabled={savingProfile}
            onPress={handleSaveProfile}
            language={lang}
          />
        </View>

        <View style={styles.card}>
          <Text style={[textStyle('headlineSm', lang), styles.heading]}>{t.passwordHeading}</Text>
          <TextField
            testID="account-current-password"
            label={t.currentPassword}
            value={currentPassword}
            onChangeText={(v) => { setCurrentPassword(v); setPasswordStatus(null); }}
            secureTextEntry
            autoCapitalize="none"
            language={lang}
          />
          <TextField
            testID="account-new-password"
            label={t.newPassword}
            value={newPassword}
            onChangeText={(v) => { setNewPassword(v); setPasswordStatus(null); }}
            secureTextEntry
            autoCapitalize="none"
            language={lang}
          />
          {passwordStatus && (
            <Text style={[textStyle('label', lang), passwordStatus.ok ? styles.success : styles.error]}>
              {passwordStatus.text}
            </Text>
          )}
          <ActionButton
            testID="change-password-submit"
            title={savingPassword ? t.updatingPassword : t.updatePassword}
            variant="secondary"
            disabled={savingPassword}
            onPress={handleChangePassword}
            language={lang}
          />
        </View>

        <View style={styles.card}>
          <Text style={[textStyle('headlineSm', lang), styles.error]}>{t.dangerHeading}</Text>
          <Text style={[textStyle('body', lang), styles.muted]}>{t.dangerInfo}</Text>
          <TextField
            testID="account-delete-password"
            label={t.deletePassword}
            value={deletePassword}
            onChangeText={(v) => { setDeletePassword(v); setDeleteError(null); }}
            error={deleteError}
            secureTextEntry
            autoCapitalize="none"
            language={lang}
          />
          <ActionButton
            testID="delete-account-submit"
            title={deleting ? t.deleting : t.deleteButton}
            variant="tertiary"
            disabled={deleting}
            onPress={handleDeleteAccount}
            language={lang}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.lg },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  heading: { color: colors.text },
  muted: { color: colors.textMuted },
  success: { color: colors.success },
  error: { color: colors.error },
});
