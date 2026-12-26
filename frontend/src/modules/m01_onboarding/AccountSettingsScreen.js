import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { changePassword } from '../../api/auth';
import ActionButton from '../../components/ActionButton';
import OptionPicker from '../../components/OptionPicker';
import { FieldError } from '../../components/FieldText';
import ParentPage, { ParentCard } from '../../components/ParentPage';
import TextField from '../../components/TextField';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, useScreenLanguage } from '../../context/LanguageContext';
import { colors, textStyle } from '../../theme';
import { LANGUAGES } from '../../utils/constants';
import { PasswordToggle } from './AuthControls';
import { AUTH_LIMITS, AUTH_TEXT } from './authText';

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
    passwordHint: `Use at least ${AUTH_LIMITS.PASSWORD_MIN_LENGTH} characters with upper and lower case letters, a number and a symbol.`,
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
    passwordHint: `کم از کم ${AUTH_LIMITS.PASSWORD_MIN_LENGTH} حروف میں بڑے اور چھوٹے انگریزی حروف، ایک ہندسہ اور ایک علامت شامل کریں۔`,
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

function PasswordField({ fieldID, language, label, value, onChangeText, disabled, error, newPassword }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (disabled || !value) setVisible(false);
  }, [disabled, value]);
  return <TextField outlined testID={fieldID} language={language} label={label} value={value} error={error}
    onChangeText={onChangeText} secureTextEntry={!visible} editable={!disabled} autoCapitalize="none" autoCorrect={false}
    autoComplete={newPassword ? 'new-password' : 'current-password'}
    trailing={<PasswordToggle buttonID={`${fieldID}-toggle`} language={language} visible={visible}
      disabled={disabled} onPress={() => setVisible((current) => !current)} />} />;
}

function Success({ language, children }) {
  return <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.success]}>{children}</Text>;
}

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
  const busy = savingProfile || savingPassword || deleting;

  const handleSaveProfile = async () => {
    if (busyRef.current) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > AUTH_LIMITS.NAME_MAX_LENGTH) {
      setProfileStatus('nameInvalid');
      return;
    }

    busyRef.current = true;
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      await updateProfile({ name: trimmed, language: preferredLang });
      setLanguage(preferredLang);
      setProfileStatus('profileSaved');
    } catch {
      setProfileStatus('network');
    } finally {
      busyRef.current = false;
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (busyRef.current) return;
    if (!currentPassword) {
      setPasswordStatus('currentRequired');
      return;
    }
    if (newPassword.length < AUTH_LIMITS.PASSWORD_MIN_LENGTH) {
      setPasswordStatus('newShort');
      return;
    }
    if (newPassword.length > AUTH_LIMITS.PASSWORD_MAX_LENGTH) {
      setPasswordStatus('passwordTooLong');
      return;
    }
    if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      setPasswordStatus('newWeak');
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
      setDeletePassword('');
      setDeleteError(null);
      setPasswordStatus('passwordSaved');
    } catch (error) {
      const status = error?.response?.status;
      setPasswordStatus(status === 401 ? 'wrongPassword' : status === 400 ? 'newWeak' : 'network');
    } finally {
      busyRef.current = false;
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (busyRef.current) return;
    if (!deletePassword) {
      setDeleteError('deletePasswordRequired');
      return;
    }

    busyRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(deletePassword);
      onAccountDeleted?.();
    } catch (error) {
      setDeleteError(error?.response?.status === 401 ? 'wrongPassword' : 'network');
    } finally {
      busyRef.current = false;
      setDeleting(false);
    }
  };

  const currentError = ['currentRequired', 'wrongPassword'].includes(passwordStatus);
  const newError = passwordStatus === 'passwordTooLong'
    ? AUTH_TEXT[lang].errors.passwordTooLong
    : ['newShort', 'newWeak'].includes(passwordStatus) && t.errors[passwordStatus];
  return <ParentPage title={t.title} onBack={onBack} language={lang}>
    <ParentCard title={t.profileHeading} icon="account" language={lang}>
      <TextField outlined testID="account-name" editable={!busy} label={t.nameLabel} value={name}
        autoCapitalize="words" error={profileStatus === 'nameInvalid' && t.errors.nameInvalid}
        onChangeText={(v) => { setName(v); setProfileStatus(null); }} language={lang} />
      <OptionPicker label={t.languageLabel} options={[
        { label: 'English', value: LANGUAGES.ENGLISH, language: LANGUAGES.ENGLISH },
        { label: 'اردو', value: LANGUAGES.URDU, language: LANGUAGES.URDU },
      ]} value={preferredLang} disabled={busy} language={lang}
        onChange={(v) => { setPreferredLang(v); setProfileStatus(null); }} />
      {profileStatus === 'profileSaved' && <Success language={lang}>{t.profileSaved}</Success>}
      <FieldError language={lang}>{profileStatus === 'network' && t.errors.network}</FieldError>
      <ActionButton testID="save-account-profile" variant="brand" title={savingProfile ? t.saving : t.saveProfile}
        disabled={busy} onPress={handleSaveProfile} language={lang} />
    </ParentCard>
    <ParentCard title={t.passwordHeading} icon="lock" language={lang}>
      <PasswordField fieldID="account-current-password" language={lang} label={t.currentPassword} value={currentPassword}
        disabled={busy} error={currentError && t.errors[passwordStatus]}
        onChangeText={(v) => { setCurrentPassword(v); setPasswordStatus(null); }} />
      <PasswordField fieldID="account-new-password" language={lang} label={t.newPassword} value={newPassword}
        newPassword disabled={busy} error={newError}
        onChangeText={(v) => { setNewPassword(v); setPasswordStatus(null); }} />
      {!newError && <Text style={[textStyle('label', lang), styles.muted]}>{t.passwordHint}</Text>}
      {passwordStatus === 'passwordSaved' && <Success language={lang}>{t.passwordSaved}</Success>}
      <FieldError language={lang}>{passwordStatus === 'network' && t.errors.network}</FieldError>
      <ActionButton testID="change-password-submit" title={savingPassword ? t.updatingPassword : t.updatePassword}
        variant="soft" disabled={busy} onPress={handleChangePassword} language={lang} />
    </ParentCard>
    <ParentCard danger title={t.dangerHeading} icon="trash" language={lang} style={styles.danger}>
      <Text style={[textStyle('body', lang), styles.muted]}>{t.dangerInfo}</Text>
      <PasswordField fieldID="account-delete-password" language={lang} label={t.deletePassword} value={deletePassword}
        disabled={busy} error={t.errors[deleteError]} onChangeText={(v) => { setDeletePassword(v); setDeleteError(null); }} />
      <ActionButton testID="delete-account-submit" title={deleting ? t.deleting : t.deleteButton}
        variant="danger" disabled={busy} onPress={handleDeleteAccount} language={lang} />
    </ParentCard>
  </ParentPage>;
}

const styles = StyleSheet.create({
  muted: { color: colors.welcomeBody },
  success: { color: colors.success },
  danger: { borderColor: colors.errorLight },
});
