import { NativeModules } from 'react-native';

// Older installations lack the offline checks. Keep the text fallback until
// the native module is installed instead of asking the default engine to speak.
export default NativeModules.OfflineSpeech ?? null;
