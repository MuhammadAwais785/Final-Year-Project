const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const defaults = getDefaultConfig(__dirname);
// Bundle the on-device Whisper model (assets/models/*.bin) in the app (M-04).
const config = { resolver: { assetExts: [...defaults.resolver.assetExts, 'bin'] } };

module.exports = mergeConfig(defaults, config);
