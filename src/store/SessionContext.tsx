import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {errorMessage, setUnauthorizedHandler} from '../api/client';
import {realtime} from '../api/realtime';
import * as sessionService from '../services/session';
import type {Account, AccountRole} from '../types';

/**
 * Authentication + app-mode state. The account comes from the LibPay
 * super app directory (via OTP sign-in or host token exchange); the
 * mode decides whether the shell shows the rider or the customer side.
 */

interface SessionContextValue {
  account: Account | null;
  signedIn: boolean;
  mode: AccountRole;
  busy: boolean;
  error: string | null;
  pendingOtp: sessionService.OtpChallenge | null;
  /** Step 1: request a one-time code for this phone number. */
  startSignIn: (phone: string) => Promise<boolean>;
  /** Step 2: verify the code and open the session. */
  confirmSignIn: (phone: string, code: string) => Promise<boolean>;
  /** Embedded entry: exchange a super-app token for a session. */
  signInWithSuperApp: (token: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  setMode: (mode: AccountRole) => void;
  clearError: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function defaultMode(account: Account): AccountRole {
  return account.roles.includes('rider') ? 'rider' : 'customer';
}

export function SessionProvider({children}: {children: React.ReactNode}) {
  const [account, setAccount] = useState<Account | null>(null);
  const [mode, setMode] = useState<AccountRole>('rider');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingOtp, setPendingOtp] = useState<sessionService.OtpChallenge | null>(null);

  // If the backend invalidates the token, drop straight to the sign-in screen.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      realtime.disconnect();
      setAccount(null);
      setPendingOtp(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const run = useCallback(async (op: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await op();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const startSignIn = useCallback(
    (phone: string) =>
      run(async () => {
        setPendingOtp(await sessionService.requestOtp(phone));
      }),
    [run],
  );

  const confirmSignIn = useCallback(
    (phone: string, code: string) =>
      run(async () => {
        if (!pendingOtp) {
          throw new Error('Request a code first');
        }
        const session = await sessionService.verifyOtp({
          requestId: pendingOtp.requestId,
          phone,
          code,
        });
        setAccount(session.account);
        setMode(defaultMode(session.account));
        setPendingOtp(null);
      }),
    [run, pendingOtp],
  );

  const signInWithSuperApp = useCallback(
    (token: string) =>
      run(async () => {
        const session = await sessionService.linkSuperAppSession(token);
        setAccount(session.account);
        setMode(defaultMode(session.account));
      }),
    [run],
  );

  const signOut = useCallback(async () => {
    realtime.disconnect();
    await sessionService.logout();
    setAccount(null);
    setPendingOtp(null);
    setError(null);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      account,
      signedIn: account !== null,
      mode,
      busy,
      error,
      pendingOtp,
      startSignIn,
      confirmSignIn,
      signInWithSuperApp,
      signOut,
      setMode,
      clearError: () => setError(null),
    }),
    [account, mode, busy, error, pendingOtp, startSignIn, confirmSignIn, signInWithSuperApp, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return ctx;
}
