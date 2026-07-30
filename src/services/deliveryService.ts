import {api} from '../api/client';
import {realtime} from '../api/realtime';
import {CONFIG} from '../config';
import type {
  ActiveDelivery,
  CompletedDelivery,
  Delivery,
  DeliveryRequest,
  DeliveryStatus,
  LocationFix,
} from '../types';

/**
 * Rider-side delivery operations against the dispatch backend.
 *
 * Offers arrive over the realtime channel (`rider.offers`); every state
 * change is confirmed through REST so the server remains the source of
 * truth. The rider's live position streams up on `rider.location` and is
 * periodically checkpointed over REST for riders on flaky connections.
 */

export type OfferListener = (request: DeliveryRequest) => void;
export type OfferWithdrawnListener = (deliveryId: string) => void;

class RiderDispatchChannel {
  private unsubscribe: (() => void) | null = null;
  private lastReportAt = 0;

  /** Go on duty: open the realtime channel and listen for offers. */
  async connect(handlers: {
    onOffer: OfferListener;
    onOfferWithdrawn?: OfferWithdrawnListener;
  }): Promise<void> {
    realtime.connect();
    this.unsubscribe?.();
    this.unsubscribe = realtime.subscribe('rider.offers', ({event, data}) => {
      if (event === 'offer' && data) {
        handlers.onOffer(data as DeliveryRequest);
      } else if (event === 'withdrawn' && data) {
        handlers.onOfferWithdrawn?.((data as {deliveryId: string}).deliveryId);
      }
    });
    await api.post('/riders/me/availability', {online: true});
  }

  /** Go off duty: stop offers and tell dispatch we are gone. */
  async disconnect(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    try {
      await api.post('/riders/me/availability', {online: false});
    } finally {
      realtime.disconnect();
    }
  }

  /** Stream the rider's position to dispatch (throttled). */
  reportLocation(fix: LocationFix): void {
    realtime.publish('rider.location', 'fix', fix);
    const now = Date.now();
    if (now - this.lastReportAt >= CONFIG.LOCATION_REPORT_INTERVAL_MS) {
      this.lastReportAt = now;
      // REST checkpoint; fire-and-forget, the socket stream is primary.
      api.post('/riders/me/location', {fix}).catch(() => {});
    }
  }
}

export const riderDispatch = new RiderDispatchChannel();

/** Accept an offer; the server returns the delivery in `accepted` state. */
export async function acceptOffer(request: DeliveryRequest): Promise<ActiveDelivery> {
  const delivery = await api.post<Delivery>(`/deliveries/${request.id}/accept`);
  return {
    ...request,
    fee: delivery.fee,
    riderCommission: delivery.riderCommission,
    paymentMethod: delivery.paymentMethod,
    status: delivery.status,
    acceptedAt: Date.now(),
  };
}

export function declineOffer(deliveryId: string): Promise<void> {
  return api.post(`/deliveries/${deliveryId}/decline`);
}

/** Advance the delivery lifecycle (picked_up, in_transit, …). */
export function updateDeliveryStatus(
  deliveryId: string,
  status: DeliveryStatus,
): Promise<Delivery> {
  return api.post<Delivery>(`/deliveries/${deliveryId}/status`, {status});
}

/**
 * Mark the package delivered and settle the rider's commission.
 * The backend performs the LibPay transfer and returns the final record.
 */
export function completeDelivery(deliveryId: string): Promise<Delivery> {
  return api.post<Delivery>(`/deliveries/${deliveryId}/complete`);
}

/** Completed deliveries for the earnings screen. */
export async function fetchRiderHistory(): Promise<CompletedDelivery[]> {
  const deliveries = await api.get<Delivery[]>('/riders/me/deliveries?status=completed');
  return deliveries.map(d => ({
    id: d.id,
    completedAt: d.completedAt ?? d.createdAt,
    fee: d.fee,
    commissionEarned: d.riderCommission,
    distanceKm: d.distanceKm,
    dropoffAddress: d.dropoff.address,
    paymentTransactionId: d.paymentTransactionId,
  }));
}

/** Any delivery still in progress (recovers state after an app restart). */
export async function fetchActiveRiderDelivery(): Promise<Delivery | null> {
  const deliveries = await api.get<Delivery[]>('/riders/me/deliveries?status=active');
  return deliveries[0] ?? null;
}
