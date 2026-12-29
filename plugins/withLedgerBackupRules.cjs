const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const excluded = `<exclude domain="file" path="SQLite"/>
    <exclude domain="sharedpref" path="SecureStore"/>`;

module.exports = function withLedgerBackupRules(config) {
  const manifestConfig = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:fullBackupContent'] = '@xml/baaki_backup_rules';
    app.$['android:dataExtractionRules'] = '@xml/baaki_extraction_rules';
    return mod;
  });

  return withDangerousMod(manifestConfig, ['android', async (mod) => {
    const resources = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    await mkdir(resources, { recursive: true });
    await Promise.all([
      writeFile(path.join(resources, 'baaki_backup_rules.xml'), `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
    ${excluded}
</full-backup-content>
`),
      writeFile(path.join(resources, 'baaki_extraction_rules.xml'), `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    ${excluded}
  </cloud-backup>
  <device-transfer>
    ${excluded}
  </device-transfer>
  <cross-platform-transfer platform="ios">
    ${excluded}
  </cross-platform-transfer>
</data-extraction-rules>
`),
    ]);
    return mod;
  }]);
};
