module.exports = {
  preset: '@react-native/jest-preset',
  // Shared goal rules live outside frontend. Resolve Babel helpers from the app as Metro does.
  modulePaths: ['<rootDir>/node_modules'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  transform: {
    '^.+\\.wav$': require.resolve('@react-native/jest-preset/jest/assetFileTransformer.js'),
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation)/)',
  ],
};
