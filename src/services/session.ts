import {api, setAuthToken} from '../api/client';
import type {Account, AuthSession} from '../types';

/**
 * Session / identity service.
 *
 * Accounts live in the LibPay super app. Two ways in:
 *   1. Embedded: the host super app hands us its user token, which the
 *      backend exchanges for a delivery-scoped session (`linkSuperAppSession`).
 *   2. Standalone: phone + OTP against the same account directory
 *      (`requestOtp` / `verifyOtp`).
 *
 * The bearer token is pushed into the HTTP client; the app keeps the
 * session in React state (SessionContext) for the lifetime of the run.
 */

export interface OtpChallenge {
  requestId: string;
  /** Seconds until the code expires. */
  expiresInSeconds: number;
}

/** Ask the backend to text a one-time code to the given phone number. */
export function requestOtp(phone: string): Promise<OtpChallenge> {
  return api.post<OtpChallenge>('/auth/otp/request', {phone});
}

/** Verify the OTP and open a session. */
export async function verifyOtp(params: {
  requestId: string;
  phone: string;
  code: string;
}): Promise<AuthSession> {
  const session = await api.post<AuthSession>('/auth/otp/verify', params);
  setAuthToken(session.token);
  return session;
}

/**
 * Exchange a LibPay super-app token for a delivery-module session.
 * Called by the host bridge when this module is embedded.
 */
export async function linkSuperAppSession(superAppToken: string): Promise<AuthSession> {
  const session = await api.post<AuthSession>('/auth/superapp/exchange', {superAppToken});
  setAuthToken(session.token);
  return session;
}

/** Fetch the current account (validates the stored token). */
export function fetchAccount(): Promise<Account> {
  return api.get<Account>('/me');
}

/** Close the session server-side and drop the local token. */
export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } catch {
    // Token may already be invalid — clearing locally is what matters.
  } finally {
    setAuthToken(null);
  }
}
