// SPDX-License-Identifier: GPL-3.0-or-later
// app.config.ts on top of app.json: what a TV build (`EXPO_TV=1`) changes and what a phone build keeps.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ExpoConfig } from 'expo/config';

import appJson from '../app.json';

/* eslint-disable @typescript-eslint/no-require-imports -- isolateModules needs a sync require */

type Make = (ctx: { config: Partial<ExpoConfig> }) => ExpoConfig;

const env = { ...process.env };

/** app.config.ts read with these env vars, as a prebuild would. */
function configWith(vars: Record<string, string>): ExpoConfig {
  Object.assign(process.env, vars);
  let make!: Make;
  jest.isolateModules(() => {
    make = (require('../app.config') as { default: Make }).default;
  });
  return make({ config: appJson.expo as Partial<ExpoConfig> });
}

afterEach(() => {
  process.env = { ...env };
});

const splashWidth = (config: ExpoConfig) =>
  (
    config.plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, { imageWidth: number }]
  )[1].imageWidth;

describe('app.config', () => {
  it('phones: the keyboard resizes the window, the launch mark stays phone-sized', () => {
    const config = configWith({ EXPO_TV: '' });
    expect(config.android?.softwareKeyboardLayoutMode).toBeUndefined();
    expect(splashWidth(config)).toBe(120);
  });

  it('TV builds: the window pans to the focused field over the keyboard (Android TV), a bigger launch mark', () => {
    const config = configWith({ EXPO_TV: '1' });
    expect(config.android?.softwareKeyboardLayoutMode).toBe('pan');
    expect(config.android?.package).toBe('app.rillwood.client');
    expect(splashWidth(config)).toBe(280);
  });

  it('gives config-tv the Android TV launcher banner', () => {
    const tvPlugin = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === '@react-native-tvos/config-tv') as [
      string,
      { androidTVBanner: string },
    ];
    expect(tvPlugin[1].androidTVBanner).toBe('./assets/tv/android-banner-320x180.png');
  });
});
