const { AndroidConfig, withAndroidStyles, withSettingsGradle } = require('expo/config-plugins');

// Gradle 9 rejects a trailing period. The launcher still uses "baaki.".
module.exports = config => {
  config = withSettingsGradle(config, mod => {
    mod.modResults.contents = mod.modResults.contents.replace(
      /^rootProject\.name\s*=\s*['"][^'"]+['"]/m,
      "rootProject.name = 'baaki'",
    );
    return mod;
  });
  // Match the launch window to the ledger while the bundled fonts load.
  return withAndroidStyles(config, mod => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      parent: { name: 'Theme.App.SplashScreen' },
      name: 'android:windowBackground',
      value: '@color/activityBackground',
    });
    return mod;
  });
};
