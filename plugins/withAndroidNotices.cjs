const { withDangerousMod } = require('expo/config-plugins');
const { copyFile, mkdir } = require('node:fs/promises');
const path = require('node:path');
const { dependencies } = require('../package.json');

// Keep notices available offline in the APK, including the font's own license.
async function writeNotices({ projectRoot, platformProjectRoot }) {
  const assets = path.join(platformProjectRoot, 'app/src/main/assets/licenses');
  await mkdir(assets, { recursive: true });
  for (const file of ['LICENSE', 'NOTICE']) {
    await copyFile(path.join(projectRoot, file), path.join(assets, file + '.txt'));
  }
  for (const name of Object.keys(dependencies)) {
    // Expo Router ships under Expo's license without a separate license file.
    const pkg = name === 'expo-router' ? 'expo' : name;
    const dir = path.join(projectRoot, 'node_modules', pkg);
    await copyFile(path.join(dir, 'LICENSE'), path.join(assets, name.replace('/', '-') + '.txt'));
  }
  await copyFile(path.join(projectRoot, 'node_modules/@expo-google-fonts/dm-sans/LICENSE_FONT'),
    path.join(assets, 'DM-Sans-OFL.txt'));
}

module.exports = config => withDangerousMod(config, ['android', async mod => {
  await writeNotices(mod.modRequest);
  return mod;
}]);
module.exports.writeNotices = writeNotices;
