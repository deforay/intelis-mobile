import * as Crypto from 'expo-crypto';
import type { Db } from '../db/types';
import { device } from '../server/device';
import type { Tablet } from './sync';

export const random = (count: number) => Crypto.getRandomBytes(count);

export const tabletOf = (db: Db): Tablet => ({ db, device, random, now: Date.now });
