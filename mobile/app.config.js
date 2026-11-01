const fs = require('fs');
const { withGradleProperties } = require('expo/config-plugins');

// R8 runs out of Metaspace with the template's 512 MB when shrinking the release build.
const withGradleMemory = (config) =>
  withGradleProperties(config, (mod) => {
    mod.modResults = mod.modResults.filter((item) => item.key !== 'org.gradle.jvmargs');
    mod.modResults.push({ type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx4096m -XX:MaxMetaspaceSize=1536m -Dfile.encoding=UTF-8' });
    return mod;
  });

// Extends app.json. SAMS_LOCAL_API=http://10.0.2.2:5005/api/v1 builds a test app for the emulator
// against a local server; store builds leave it unset and use the HTTPS production API.
module.exports = ({ config }) => {
  const local = process.env.SAMS_LOCAL_API;
  const plugins = config.plugins.map((p) =>
    local && Array.isArray(p) && p[0] === 'expo-build-properties'
      ? [p[0], { ...p[1], android: { ...p[1].android, usesCleartextTraffic: true } }]
      : p
  );
  return {
    ...config,
    // google-services.json comes from the Firebase console and is what lets the app receive push
    android: { ...config.android, ...(fs.existsSync('./google-services.json') && { googleServicesFile: './google-services.json' }) },
    plugins: [...plugins, ['expo-notifications', { color: '#2F6BFF' }], './plugins/withReleaseSigning', withGradleMemory],
    extra: { ...config.extra, apiUrl: local || config.extra.apiUrl },
  };
};
