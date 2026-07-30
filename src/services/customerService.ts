import {api} from '../api/client';
import {realtime} from '../api/realtime';
import type {
  Delivery,
  DeliveryQuote,
  DeliveryStatusEvent,
  GeoPoint,
  LocationFix,
  NearbyRider,
  PaymentMethod,
  RiderLocationEvent,
} from '../types';

/**
 * Customer-side delivery operations: pricing, creating requests
 * (broadcast to nearby riders or aimed at a specific motorcyclist),
 * live tracking, payment and cancellation.
 */

export interface NewDeliveryStopInput {
  address: string;
  contactName: string;
  contactPhone: string;
  point?: GeoPoint;
}

export interface NewDeliveryInput {
  pickup: NewDeliveryStopInput;
  dropoff: NewDeliveryStopInput;
  packageNote: string;
  paymentMethod: PaymentMethod;
  /** Omit to broadcast to any nearby rider. */
  riderId?: string;
}

/** Price a trip before committing. */
export function fetchQuote(params: {
  pickup: NewDeliveryStopInput;
  dropoff: NewDeliveryStopInput;
}): Promise<DeliveryQuote> {
  return api.post<DeliveryQuote>('/deliveries/quote', params as never);
}

/** Riders currently available around the pickup point. */
export function fetchNearbyRiders(around?: GeoPoint): Promise<NearbyRider[]> {
  const query = around
    ? `?lat=${around.latitude}&lng=${around.longitude}`
    : '';
  return api.get<NearbyRider[]>(`/riders/nearby${query}`);
}

/** Create the delivery request; dispatch starts finding a rider. */
export function createDelivery(input: NewDeliveryInput): Promise<Delivery> {
  return api.post<Delivery>('/deliveries', input as never);
}

export function fetchDelivery(deliveryId: string): Promise<Delivery> {
  return api.get<Delivery>(`/deliveries/${deliveryId}`);
}

/** The customer's deliveries, newest first. */
export function fetchCustomerDeliveries(): Promise<Delivery[]> {
  return api.get<Delivery[]>('/customers/me/deliveries');
}

export function cancelDelivery(deliveryId: string): Promise<Delivery> {
  return api.post<Delivery>(`/deliveries/${deliveryId}/cancel`);
}

/**
 * Pay for a delivery. `libpay` charges the customer's super-app wallet;
 * `cash` records the intent so the rider collects on drop-off.
 */
export function payForDelivery(
  deliveryId: string,
  method: PaymentMethod,
): Promise<Delivery> {
  return api.post<Delivery>(`/payments/deliveries/${deliveryId}/pay`, {method});
}

export interface DeliveryTrackingHandlers {
  onStatus?: (event: DeliveryStatusEvent) => void;
  onRiderLocation?: (fix: LocationFix) => void;
}

/**
 * Live tracking for one delivery: status transitions and the assigned
 * rider's GPS stream. Returns an unsubscribe function.
 */
export function trackDelivery(
  deliveryId: string,
  handlers: DeliveryTrackingHandlers,
): () => void {
  realtime.connect();
  const unsubscribe = realtime.subscribe(`delivery.${deliveryId}`, ({event, data}) => {
    if (event === 'status' && data) {
      handlers.onStatus?.(data as DeliveryStatusEvent);
    } else if (event === 'rider_location' && data) {
      handlers.onRiderLocation?.((data as RiderLocationEvent).fix);
    }
  });
  return unsubscribe;
}
