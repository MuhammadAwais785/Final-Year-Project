import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { ChildProfileProvider } from './src/context/ChildProfileContext';
import { LanguageProvider } from './src/context/LanguageContext';
import AppNavigator from './src/navigation/AppNavigator';
import { colors } from './src/theme';
import StorageGate from './src/storage/StorageGate';

const SpeechCheckProvider = __DEV__
  ? require('./src/modules/m04_speech_ai/deviceCheck/SpeechCheckProvider').default
  : React.Fragment;

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={colors.parentBackground} />
      <StorageGate>
        <AuthProvider>
          <LanguageProvider>
            <ChildProfileProvider>
              <SpeechCheckProvider>
                <AppNavigator />
              </SpeechCheckProvider>
            </ChildProfileProvider>
          </LanguageProvider>
        </AuthProvider>
      </StorageGate>
    </SafeAreaProvider>
  );
}
