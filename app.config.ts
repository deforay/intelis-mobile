/// <reference types="node" />
import { execSync } from 'node:child_process';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/** A test build may use http://, to reach a practice server on this computer. A release build may not. */
const allowHttp = process.env.INTELIS_TEST_BUILD === '1';

// Expo's build servers have no git folder, and give the commit in the environment.
const commit = (process.env.EAS_BUILD_GIT_COMMIT_HASH ?? execSync('git rev-parse HEAD').toString()).slice(0, 7);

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
  extra: { ...config.extra, allowHttp, commit },
});
