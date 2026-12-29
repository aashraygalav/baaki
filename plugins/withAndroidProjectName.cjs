const { AndroidConfig, withAndroidStyles, withAppBuildGradle, withProjectBuildGradle, withSettingsGradle } = require('expo/config-plugins');

// Gradle 9 rejects a trailing period. The launcher still uses "baaki.".
module.exports = config => {
  config = withSettingsGradle(config, mod => {
    mod.modResults.contents = mod.modResults.contents.replace(
      /^rootProject\.name\s*=\s*['"][^'"]+['"]/m,
      "rootProject.name = 'baaki'",
    );
    return mod;
  });
  // Native assertions can include absolute paths even in stripped release libraries.
  config = withAppBuildGradle(config, mod => {
    if (!mod.modResults.contents.includes('-ffile-prefix-map=')) {
      mod.modResults.contents += `
def nativeFlags = android.defaultConfig.externalNativeBuild.cmake.cppFlags
def sourceRoot = rootProject.projectDir.parentFile.absolutePath.replace(File.separator, "/")
def gradleCache = gradle.gradleUserHomeDir.absolutePath.replace(File.separator, "/")
nativeFlags.add("-ffile-prefix-map=$sourceRoot=baaki")
nativeFlags.add("-ffile-prefix-map=$gradleCache=gradle")
`;
    }
    return mod;
  });
  // The bundled Windows Ninja cannot create deep React Native codegen paths.
  // Have CMake hash long object names before they reach the Windows limit.
  config = withProjectBuildGradle(config, mod => {
    if (!mod.modResults.contents.includes('-DCMAKE_OBJECT_PATH_MAX=')) {
      const cmake = `
if (System.getProperty("os.name").startsWith("Windows")) {
    subprojects { module ->
        ["com.android.application", "com.android.library"].each { pluginId ->
            module.pluginManager.withPlugin(pluginId) {
                def app = pluginId == "com.android.application"
                if (app) {
                    // Leave room for the generated gesture handler target and its hash.
                    module.android.externalNativeBuild.cmake.buildStagingDirectory = rootProject.file("../.expo/c")
                }
                module.android.defaultConfig.externalNativeBuild.cmake.arguments.add(app ? "-DCMAKE_OBJECT_PATH_MAX=255" : "-DCMAKE_OBJECT_PATH_MAX=240")
            }
        }
    }
}

`;
      mod.modResults.contents = mod.modResults.contents.replace(/^apply plugin:/m, cmake + 'apply plugin:');
    }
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
