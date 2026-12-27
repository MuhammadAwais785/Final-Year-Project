const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const defaults = getDefaultConfig(__dirname);
// Bundle the on-device Whisper model (assets/models/*.bin) in the app (M-04).
const config = {
  // Only the dependency-free rules are shared with the separately deployed API.
  watchFolders: [path.resolve(__dirname, '../backend/src/shared')],
  resolver: {
    assetExts: [...defaults.resolver.assetExts, 'bin'],
    // Babel helpers for the shared files resolve against the app's dependencies.
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
    resolveRequest(context, moduleName, platform) {
      // @noble/hashes 1.8 exports ./crypto. Its browser map adds .js too early
      // for Metro, so resolve this export before applying the browser map.
      const options = moduleName === '@noble/hashes/crypto'
        ? { ...context, unstable_applyBrowserSpecAfterExports: true }
        : context;
      return context.resolveRequest(options, moduleName, platform);
    },
  },
};

module.exports = mergeConfig(defaults, config);
