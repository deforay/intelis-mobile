import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { Device } from './client';

/** Such as "samsung SM-A145F". A header takes plain characters only. */
function modelName(constants: object): string {
  const { Brand = '', Model = '' } = constants as { Brand?: string; Model?: string };
  const name = Model.toLowerCase().startsWith(Brand.toLowerCase()) ? Model : `${Brand} ${Model}`;
  return name.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 100);
}

export const device: Device = {
  appVersion: Application.nativeApplicationVersion ?? '',
  deviceId: Application.getAndroidId(),
  deviceModel: modelName(Platform.constants),
  osVersion: String(Platform.constants && 'Release' in Platform.constants ? Platform.constants.Release : Platform.Version),
};

const commit = Constants.expoConfig?.extra?.commit;

/**
 * Such as "Version 3.0.0 (30004) · 4b7c054". An update over the air keeps the version and the
 * build number, so the commit tells which code the tablet runs.
 */
export const versionText = `Version ${device.appVersion} (${Application.nativeBuildVersion ?? ''})${commit ? ` · ${commit}` : ''}`;

export const allowHttp = Constants.expoConfig?.extra?.allowHttp === true;
