import {api} from '../api/client';
import type {Motorcycle, RiderProfile, Wallet} from '../types';

/**
 * Motorcyclist profile — the rider identity joined to the LibPay
 * super-app account (`libpayAccountId`). The backend owns verification,
 * rating and delivery counters; the rider can edit personal and
 * motorcycle details, which re-triggers verification where required.
 */

export function fetchRiderProfile(): Promise<RiderProfile> {
  return api.get<RiderProfile>('/riders/me/profile');
}

export interface RiderProfileUpdate {
  fullName?: string;
  photoUrl?: string;
  licenseNumber?: string;
  motorcycle?: Motorcycle;
}

export function updateRiderProfile(update: RiderProfileUpdate): Promise<RiderProfile> {
  return api.patch<RiderProfile>('/riders/me/profile', update as never);
}

/** Submit the profile for (re-)verification after document changes. */
export function submitForVerification(): Promise<RiderProfile> {
  return api.post<RiderProfile>('/riders/me/profile/verify');
}

/** LibPay wallet linked to this account (shared with the super app). */
export function fetchWallet(): Promise<Wallet> {
  return api.get<Wallet>('/wallet');
}
