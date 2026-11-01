const fs = require('fs');
const path = require('path');
const { withAppBuildGradle } = require('expo/config-plugins');

// Signs release builds with the upload key in credentials/keystore.properties (git-ignored).
// Without that file the build keeps Expo's default debug signing, which Play Console rejects.
module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    const props = path.join(mod.modRequest.projectRoot, 'credentials', 'keystore.properties');
    if (!fs.existsSync(props) || mod.modResults.contents.includes('samsUpload')) return mod;
    let gradle = mod.modResults.contents;
    gradle = gradle.replace(
      /signingConfigs \{/,
      `signingConfigs {
        samsUpload {
            def p = new Properties()
            file("${props.replace(/\\/g, '/')}").withInputStream { p.load(it) }
            storeFile file(p['storeFile'])
            storePassword p['storePassword']
            keyAlias p['keyAlias']
            keyPassword p['keyPassword']
        }`
    );
    // only the release block: debug builds keep the debug key
    gradle = gradle.replace(/(release \{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.samsUpload');
    mod.modResults.contents = gradle;
    return mod;
  });
