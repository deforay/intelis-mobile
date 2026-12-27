import type { ConfigContext, ExpoConfig } from 'expo/config';

/** A test build may use http://, to reach a practice server on this computer. A release build may not. */
const allowHttp = process.env.INTELIS_TEST_BUILD === '1';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? 'InteLIS',
  slug: config.slug ?? 'intelis-mobile',
  plugins: [
    ...(config.plugins ?? []),
    ['expo-build-properties', { android: { usesCleartextTraffic: allowHttp } }],
  ],
  // A new version without Google Play reaches only apps of the same version, so it never meets other Android code.
  runtimeVersion: { policy: 'appVersion' },
  updates: {
    ...config.updates,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0,
    requestHeaders: { 'expo-channel-name': allowHttp ? 'test' : 'production' },
  },
  extra: { ...config.extra, allowHttp },
});
