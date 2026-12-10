const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { withNativeWind } = require('nativewind/metro');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
// Excludes Gradle's native-build scratch dirs from the file watcher. Without
// this, a concurrent `run-android` (which creates and deletes .cxx/CMakeFiles
// subdirectories rapidly during the native compile step) crashes Metro's
// fallback watcher entirely — no Watchman here (skipped deliberately, see
// plan §0), and the fallback watcher throws an uncaught ENOENT when a
// directory it just started watching disappears mid-scan.
const config = {
  resolver: {
    blockList: [/\/android\/.*\/\.cxx\/.*/, /\/android\/app\/build\/.*/],
  },
};

module.exports = withNativeWind(
  mergeConfig(getDefaultConfig(__dirname), config),
  {
    input: './global.css',
  },
);
