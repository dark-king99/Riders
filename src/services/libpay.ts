import {api} from '../api/client';
import type {PaymentResult, Wallet} from '../types';

/**
 * LibPay payment operations, executed by the backend against the
 * super app's payment rails. The delivery module never holds card or
 * wallet credentials — it only references the `libpayAccountId` that
 * links this profile to the super-app wallet.
 */

/** Current LibPay wallet balance for the signed-in account. */
export function fetchWalletBalance(): Promise<Wallet> {
  return api.get<Wallet>('/wallet');
}

/**
 * Settle the rider's commission for a completed delivery into their
 * LibPay wallet. Idempotent per delivery — the backend returns the
 * existing transaction if the payout already happened.
 */
export function requestPayout(params: {
  deliveryId: string;
  amount: number;
}): Promise<PaymentResult> {
  return api.post<PaymentResult>('/wallet/payouts', params);
}

/** Move wallet funds out to the rider's linked bank/mobile-money account. */
export function withdrawFromWallet(amount: number): Promise<PaymentResult> {
  return api.post<PaymentResult>('/wallet/withdrawals', {amount});
}
