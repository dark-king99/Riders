import {ApiError} from '../api/client';
import {realtime} from '../api/realtime';
import type {
  Account,
  AuthSession,
  Delivery,
  DeliveryQuote,
  DeliveryRequest,
  DeliveryStop,
  GeoPoint,
  LocationFix,
  NearbyRider,
  PaymentMethod,
  RiderProfile,
  Wallet,
} from '../types';

/**
 * On-device preview backend.
 *
 * Serves the exact API contract in `src/api` + `src/services` from
 * memory so the app is fully explorable before the real backend exists:
 * dispatch offers while the rider is online, a simulated motorcyclist
 * (with live GPS movement) for customer requests, quotes, payments and
 * wallet settlement. Installed only when `CONFIG.PREVIEW_MODE` is on —
 * nothing in the production code path references this module.
 */

const LATENCY_MS = 350;
const CENTER: GeoPoint = {latitude: 6.3005, longitude: -10.7969}; // Monrovia
const CURRENCY = 'LRD';
const COMMISSION_RATE = 0.8;

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// -- geo helpers -------------------------------------------------------------

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Deterministic pseudo-geocode: same address → same point near town. */
function geocode(address: string): GeoPoint {
  let hash = 0;
  for (let i = 0; i < address.length; i++) {
    hash = (hash * 31 + address.charCodeAt(i)) | 0;
  }
  const u = ((hash >>> 0) % 1000) / 1000;
  const v = ((hash >>> 10) % 1000) / 1000;
  return {
    latitude: CENTER.latitude + (u - 0.5) * 0.09,
    longitude: CENTER.longitude + (v - 0.5) * 0.09,
  };
}

function headingBetween(a: GeoPoint, b: GeoPoint): number {
  const dLon = b.longitude - a.longitude;
  const dLat = b.latitude - a.latitude;
  return (Math.atan2(dLon, dLat) * 180) / Math.PI + (dLon < 0 ? 360 : 0);
}

// -- seed data ---------------------------------------------------------------

const account: Account = {
  id: 'acc_preview',
  fullName: 'Samuel Kollie',
  phone: '+231 77 555 0100',
  roles: ['rider', 'customer'],
  libpayAccountId: 'LP-2214-8801',
};

let profile: RiderProfile = {
  accountId: account.id,
  libpayAccountId: account.libpayAccountId,
  fullName: account.fullName,
  phone: account.phone,
  rating: 4.8,
  totalDeliveries: 214,
  memberSince: '2024',
  verification: 'verified',
  licenseNumber: 'MC-88-1042',
  motorcycle: {make: 'Honda', model: 'CG 125', year: '2021', color: 'Red', plateNumber: 'MC-4471'},
  commissionRate: COMMISSION_RATE,
};

const wallet: Wallet = {balance: 2680, currency: CURRENCY, libpayAccountId: account.libpayAccountId};

const NEARBY_RIDERS: NearbyRider[] = [
  {
    id: 'rid_01',
    fullName: 'Prince Weah',
    rating: 4.9,
    totalDeliveries: 302,
    distanceKm: 0.8,
    motorcycle: {make: 'Honda', model: 'CG 125', plateNumber: 'MC-1180', color: 'Black'},
    location: {latitude: 6.3068, longitude: -10.8011},
  },
  {
    id: 'rid_02',
    fullName: 'Fatu Sherman',
    rating: 4.7,
    totalDeliveries: 187,
    distanceKm: 1.4,
    motorcycle: {make: 'TVS', model: 'HLX 150', plateNumber: 'MC-2093', color: 'Blue'},
    location: {latitude: 6.2921, longitude: -10.7885},
  },
  {
    id: 'rid_03',
    fullName: 'James Doe',
    rating: 4.8,
    totalDeliveries: 251,
    distanceKm: 2.1,
    motorcycle: {make: 'Bajaj', model: 'Boxer', plateNumber: 'MC-3327', color: 'Red'},
    location: {latitude: 6.3129, longitude: -10.7801},
  },
];

const OFFER_STOPS: {pickup: DeliveryStop; dropoff: DeliveryStop; note: string}[] = [
  {
    pickup: {
      label: 'Pickup',
      address: 'Benson Street, Monrovia',
      contactName: 'Mercy Kollie',
      contactPhone: '+231 77 010 1122',
      point: {latitude: 6.3106, longitude: -10.8047},
    },
    dropoff: {
      label: 'Drop-off',
      address: 'Sinkor 12th Street, Monrovia',
      contactName: 'Prince Weah',
      contactPhone: '+231 88 040 7788',
      point: {latitude: 6.2837, longitude: -10.7726},
    },
    note: 'Envelope with documents — keep dry.',
  },
  {
    pickup: {
      label: 'Pickup',
      address: 'Waterside Market, Monrovia',
      contactName: 'Korto Nagbe',
      contactPhone: '+231 88 020 3344',
      point: {latitude: 6.3178, longitude: -10.8103},
    },
    dropoff: {
      label: 'Drop-off',
      address: 'Congo Town, Tubman Blvd',
      contactName: 'Samuel Togba',
      contactPhone: '+231 77 050 9900',
      point: {latitude: 6.2701, longitude: -10.7423},
    },
    note: 'Food order, handle upright.',
  },
  {
    pickup: {
      label: 'Pickup',
      address: 'ELWA Junction, Paynesville',
      contactName: 'Fatu Sherman',
      contactPhone: '+231 77 030 5566',
      point: {latitude: 6.2532, longitude: -10.7048},
    },
    dropoff: {
      label: 'Drop-off',
      address: 'Red Light Market, Paynesville',
      contactName: 'Miatta Flomo',
      contactPhone: '+231 88 060 1212',
      point: {latitude: 6.2419, longitude: -10.6858},
    },
    note: 'Small electronics box, fragile.',
  },
];

// -- state -------------------------------------------------------------------

let counter = 0;
const deliveries = new Map<string, Delivery>();
let riderOnline = false;
let pendingOffer: DeliveryRequest | null = null;
let offerTimer: ReturnType<typeof setTimeout> | null = null;
let offerExpiryTimer: ReturnType<typeof setTimeout> | null = null;
const movementTimers = new Map<string, ReturnType<typeof setInterval>>();
let lastRiderFix: LocationFix | null = null;

function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter}`;
}

function priceFor(distanceKm: number): {fee: number; rider: number; platform: number} {
  const fee = Math.max(100, Math.round((150 + distanceKm * 60) / 5) * 5);
  const rider = Math.round(fee * COMMISSION_RATE * 100) / 100;
  return {fee, rider, platform: Math.round((fee - rider) * 100) / 100};
}

// Seed some completed history so earnings screens have content.
(() => {
  const now = Date.now();
  const seeds = [
    {hoursAgo: 3, stop: OFFER_STOPS[0]},
    {hoursAgo: 7, stop: OFFER_STOPS[1]},
    {hoursAgo: 30, stop: OFFER_STOPS[2]},
    {hoursAgo: 52, stop: OFFER_STOPS[1]},
  ];
  for (const seed of seeds) {
    const distanceKm =
      Math.round(haversineKm(seed.stop.pickup.point, seed.stop.dropoff.point) * 13) / 10;
    const price = priceFor(distanceKm);
    const id = nextId('dlv');
    deliveries.set(id, {
      id,
      createdAt: now - seed.hoursAgo * 3600_000,
      status: 'completed',
      pickup: seed.stop.pickup,
      dropoff: seed.stop.dropoff,
      distanceKm,
      fee: price.fee,
      riderCommission: price.rider,
      platformCommission: price.platform,
      currency: CURRENCY,
      packageNote: seed.stop.note,
      paymentMethod: 'libpay',
      paymentStatus: 'paid',
      customerId: 'acc_other',
      rider: null,
      paymentTransactionId: `LIBPAY-${id.toUpperCase()}`,
      completedAt: now - seed.hoursAgo * 3600_000 + 25 * 60_000,
    });
  }
})();

// -- rider-side dispatch simulation ------------------------------------------

function scheduleOffer(delayMs: number): void {
  clearOfferTimers();
  offerTimer = setTimeout(() => {
    const busy = [...deliveries.values()].some(
      d => d.rider?.id === 'me' && !['completed', 'cancelled', 'declined'].includes(d.status),
    );
    if (!riderOnline || pendingOffer || busy) {
      scheduleOffer(15_000);
      return;
    }
    const stop = OFFER_STOPS[counter % OFFER_STOPS.length];
    const distanceKm = Math.round(haversineKm(stop.pickup.point, stop.dropoff.point) * 13) / 10;
    const price = priceFor(distanceKm);
    const id = nextId('dlv');
    deliveries.set(id, {
      id,
      createdAt: Date.now(),
      status: 'pending',
      pickup: stop.pickup,
      dropoff: stop.dropoff,
      distanceKm,
      fee: price.fee,
      riderCommission: price.rider,
      platformCommission: price.platform,
      currency: CURRENCY,
      packageNote: stop.note,
      paymentMethod: 'libpay',
      paymentStatus: 'paid',
      customerId: 'acc_other',
      rider: null,
    });
    pendingOffer = {
      id,
      createdAt: Date.now(),
      pickup: stop.pickup,
      dropoff: stop.dropoff,
      distanceKm,
      fee: price.fee,
      riderCommission: price.rider,
      packageNote: stop.note,
      expiresInSeconds: 30,
    };
    realtime.deliverLocal('rider.offers', 'offer', pendingOffer);
    offerExpiryTimer = setTimeout(() => {
      if (pendingOffer?.id === id) {
        realtime.deliverLocal('rider.offers', 'withdrawn', {deliveryId: id});
        pendingOffer = null;
        scheduleOffer(20_000);
      }
    }, 30_000);
  }, delayMs);
}

function clearOfferTimers(): void {
  if (offerTimer) {
    clearTimeout(offerTimer);
    offerTimer = null;
  }
  if (offerExpiryTimer) {
    clearTimeout(offerExpiryTimer);
    offerExpiryTimer = null;
  }
}

// -- customer-side rider simulation ------------------------------------------

function emitStatus(delivery: Delivery): void {
  realtime.deliverLocal(`delivery.${delivery.id}`, 'status', {
    deliveryId: delivery.id,
    status: delivery.status,
    delivery: {...delivery},
  });
}

/** Drive a simulated motorcyclist from `from` to `to`, then call done. */
function ride(
  deliveryId: string,
  from: GeoPoint,
  to: GeoPoint,
  durationMs: number,
  done: () => void,
): void {
  const stepMs = 2000;
  const steps = Math.max(2, Math.round(durationMs / stepMs));
  let step = 0;
  stopRide(deliveryId);
  const timer = setInterval(() => {
    step += 1;
    const t = Math.min(1, step / steps);
    const point: GeoPoint = {
      latitude: from.latitude + (to.latitude - from.latitude) * t,
      longitude: from.longitude + (to.longitude - from.longitude) * t,
    };
    const fix: LocationFix = {
      ...point,
      heading: headingBetween(from, to),
      speedKmh: t >= 1 ? 0 : 22 + Math.random() * 14,
      accuracy: 6,
      timestamp: Date.now(),
    };
    realtime.deliverLocal(`delivery.${deliveryId}`, 'rider_location', {
      riderId: deliveries.get(deliveryId)?.rider?.id ?? 'rid_sim',
      fix,
    });
    if (t >= 1) {
      stopRide(deliveryId);
      done();
    }
  }, stepMs);
  movementTimers.set(deliveryId, timer);
}

function stopRide(deliveryId: string): void {
  const timer = movementTimers.get(deliveryId);
  if (timer) {
    clearInterval(timer);
    movementTimers.delete(deliveryId);
  }
}

function simulateCustomerDelivery(delivery: Delivery, requestedRider?: NearbyRider): void {
  const assign = async () => {
    await wait(4000);
    const current = deliveries.get(delivery.id);
    if (!current || current.status !== 'searching') {
      return;
    }
    const sim = requestedRider ?? NEARBY_RIDERS[counter % NEARBY_RIDERS.length];
    current.rider = {
      id: sim.id,
      fullName: sim.fullName,
      phone: '+231 88 700 4321',
      rating: sim.rating,
      plateNumber: sim.motorcycle.plateNumber,
    };
    current.status = 'accepted';
    emitStatus(current);

    ride(current.id, sim.location, current.pickup.point, 22_000, () => {
      const d = deliveries.get(current.id);
      if (!d || d.status === 'cancelled') {
        return;
      }
      d.status = 'picked_up';
      emitStatus(d);
      setTimeout(() => {
        const d2 = deliveries.get(current.id);
        if (!d2 || d2.status === 'cancelled') {
          return;
        }
        d2.status = 'in_transit';
        emitStatus(d2);
        ride(d2.id, d2.pickup.point, d2.dropoff.point, 34_000, () => {
          const d3 = deliveries.get(current.id);
          if (!d3 || d3.status === 'cancelled') {
            return;
          }
          d3.status = 'delivered';
          emitStatus(d3);
          setTimeout(() => {
            const d4 = deliveries.get(current.id);
            if (!d4 || d4.status === 'cancelled') {
              return;
            }
            if (d4.paymentStatus !== 'paid') {
              d4.paymentStatus = 'paid';
              d4.paymentTransactionId =
                d4.paymentMethod === 'cash'
                  ? `CASH-${d4.id.toUpperCase()}`
                  : `LIBPAY-${d4.id.toUpperCase()}`;
            }
            d4.status = 'completed';
            d4.completedAt = Date.now();
            emitStatus(d4);
          }, 4000);
        });
      }, 4000);
    });
  };
  void assign();
}

// -- request router ----------------------------------------------------------

function notFound(path: string): never {
  throw new ApiError(`Preview backend has no route for ${path}`, 404);
}

function requireDelivery(id: string): Delivery {
  const delivery = deliveries.get(id);
  if (!delivery) {
    throw new ApiError('Delivery not found', 404);
  }
  return delivery;
}

export async function handlePreviewRequest(
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  await wait(LATENCY_MS);
  const payload = (body ?? {}) as Record<string, any>;
  const [route, query] = path.split('?');

  // ---- auth ----
  if (method === 'POST' && route === '/auth/otp/request') {
    return {requestId: nextId('otp'), expiresInSeconds: 300};
  }
  if (method === 'POST' && (route === '/auth/otp/verify' || route === '/auth/superapp/exchange')) {
    const session: AuthSession = {token: 'preview-token', account};
    return session;
  }
  if (method === 'POST' && route === '/auth/logout') {
    riderOnline = false;
    clearOfferTimers();
    return {};
  }
  if (method === 'GET' && route === '/me') {
    return account;
  }

  // ---- rider profile & wallet ----
  if (route === '/riders/me/profile') {
    if (method === 'PATCH') {
      profile = {
        ...profile,
        ...(payload.fullName ? {fullName: payload.fullName} : null),
        ...(payload.licenseNumber ? {licenseNumber: payload.licenseNumber} : null),
        ...(payload.motorcycle ? {motorcycle: {...profile.motorcycle, ...payload.motorcycle}} : null),
      };
    }
    return {...profile};
  }
  if (method === 'POST' && route === '/riders/me/profile/verify') {
    profile = {...profile, verification: 'pending'};
    return {...profile};
  }
  if (method === 'GET' && route === '/wallet') {
    return {...wallet};
  }
  if (method === 'POST' && (route === '/wallet/payouts' || route === '/wallet/withdrawals')) {
    const amount = Number(payload.amount ?? 0);
    if (route === '/wallet/withdrawals') {
      if (amount > wallet.balance) {
        throw new ApiError('Insufficient wallet balance', 422);
      }
      wallet.balance = Math.round((wallet.balance - amount) * 100) / 100;
    }
    return {
      success: true,
      transactionId: nextId('LIBPAY').toUpperCase(),
      amount,
      method: 'libpay' satisfies PaymentMethod,
    };
  }

  // ---- rider duty ----
  if (method === 'POST' && route === '/riders/me/availability') {
    riderOnline = Boolean(payload.online);
    if (riderOnline) {
      scheduleOffer(8000);
    } else {
      clearOfferTimers();
      pendingOffer = null;
    }
    return {};
  }
  if (method === 'POST' && route === '/riders/me/location') {
    lastRiderFix = (payload.fix as LocationFix) ?? lastRiderFix;
    return {};
  }
  if (method === 'GET' && route === '/riders/me/deliveries') {
    const wantCompleted = query?.includes('status=completed');
    const mine = [...deliveries.values()].filter(d =>
      wantCompleted
        ? d.status === 'completed'
        : d.rider?.id === 'me' && !['completed', 'cancelled', 'declined'].includes(d.status),
    );
    return mine.sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
  }
  if (method === 'GET' && route === '/riders/nearby') {
    return NEARBY_RIDERS.map(r => ({...r}));
  }

  // ---- customer ----
  if (method === 'POST' && route === '/deliveries/quote') {
    const pickup = geocode(String(payload.pickup?.address ?? ''));
    const dropoff = geocode(String(payload.dropoff?.address ?? ''));
    const distanceKm = Math.round(haversineKm(pickup, dropoff) * 13) / 10;
    const price = priceFor(distanceKm);
    const quote: DeliveryQuote = {
      distanceKm,
      fee: price.fee,
      riderCommission: price.rider,
      platformCommission: price.platform,
      currency: CURRENCY,
      etaMinutes: Math.max(10, Math.round(distanceKm * 4) + 8),
    };
    return quote;
  }
  if (method === 'POST' && route === '/deliveries') {
    const pickupPoint = geocode(String(payload.pickup?.address ?? ''));
    const dropoffPoint = geocode(String(payload.dropoff?.address ?? ''));
    const distanceKm = Math.round(haversineKm(pickupPoint, dropoffPoint) * 13) / 10;
    const price = priceFor(distanceKm);
    const requestedRider = NEARBY_RIDERS.find(r => r.id === payload.riderId);
    const id = nextId('dlv');
    const delivery: Delivery = {
      id,
      createdAt: Date.now(),
      status: 'searching',
      pickup: {label: 'Pickup', point: pickupPoint, ...payload.pickup},
      dropoff: {label: 'Drop-off', point: dropoffPoint, ...payload.dropoff},
      distanceKm,
      fee: price.fee,
      riderCommission: price.rider,
      platformCommission: price.platform,
      currency: CURRENCY,
      packageNote: String(payload.packageNote ?? ''),
      paymentMethod: (payload.paymentMethod as PaymentMethod) ?? 'libpay',
      paymentStatus: 'unpaid',
      customerId: account.id,
      rider: null,
      requestedRiderId: requestedRider?.id,
    };
    deliveries.set(id, delivery);
    simulateCustomerDelivery(delivery, requestedRider);
    return {...delivery};
  }
  if (method === 'GET' && route === '/customers/me/deliveries') {
    return [...deliveries.values()]
      .filter(d => d.customerId === account.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  // ---- delivery lifecycle ----
  const deliveryMatch = route.match(/^\/deliveries\/([^/]+)(?:\/(\w+))?$/);
  if (deliveryMatch) {
    const delivery = requireDelivery(deliveryMatch[1]);
    const verb = deliveryMatch[2];
    if (method === 'GET' && !verb) {
      return {...delivery};
    }
    if (method === 'POST' && verb === 'accept') {
      if (pendingOffer?.id === delivery.id) {
        pendingOffer = null;
        clearOfferTimers();
      }
      delivery.status = 'accepted';
      delivery.rider = {
        id: 'me',
        fullName: profile.fullName,
        phone: profile.phone,
        rating: profile.rating,
        plateNumber: profile.motorcycle.plateNumber,
      };
      return {...delivery};
    }
    if (method === 'POST' && verb === 'decline') {
      if (pendingOffer?.id === delivery.id) {
        pendingOffer = null;
        scheduleOffer(18_000);
      }
      delivery.status = 'declined';
      return {...delivery};
    }
    if (method === 'POST' && verb === 'status') {
      delivery.status = payload.status;
      emitStatus(delivery);
      return {...delivery};
    }
    if (method === 'POST' && verb === 'complete') {
      delivery.status = 'completed';
      delivery.completedAt = Date.now();
      delivery.paymentStatus = 'paid';
      delivery.paymentTransactionId = delivery.paymentTransactionId ?? `LIBPAY-${delivery.id.toUpperCase()}`;
      if (delivery.rider?.id === 'me') {
        wallet.balance = Math.round((wallet.balance + delivery.riderCommission) * 100) / 100;
        profile = {...profile, totalDeliveries: profile.totalDeliveries + 1};
        scheduleOffer(20_000);
      }
      emitStatus(delivery);
      return {...delivery};
    }
    if (method === 'POST' && verb === 'cancel') {
      stopRide(delivery.id);
      delivery.status = 'cancelled';
      if (delivery.paymentStatus === 'paid' && delivery.paymentMethod === 'libpay') {
        delivery.paymentStatus = 'refunded';
      }
      emitStatus(delivery);
      return {...delivery};
    }
  }

  // ---- payments ----
  const payMatch = route.match(/^\/payments\/deliveries\/([^/]+)\/pay$/);
  if (method === 'POST' && payMatch) {
    const delivery = requireDelivery(payMatch[1]);
    delivery.paymentMethod = (payload.method as PaymentMethod) ?? delivery.paymentMethod;
    delivery.paymentStatus = 'paid';
    delivery.paymentTransactionId = `LIBPAY-${delivery.id.toUpperCase()}`;
    emitStatus(delivery);
    return {...delivery};
  }

  notFound(path);
}

/** Frames published by the app (e.g. the rider's own GPS stream). */
export function handlePreviewPublish(topic: string, _event: string, data: unknown): void {
  if (topic === 'rider.location') {
    lastRiderFix = (data as LocationFix) ?? lastRiderFix;
  }
}
