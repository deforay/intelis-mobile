import { requireNativeModule } from 'expo-modules-core';

const native = requireNativeModule<{ now(): number }>('SteadyClock');

/** Milliseconds since the phone started, sleep included. Changing the time of the phone does not change it. */
export const steadyNow = (): number => native.now();
