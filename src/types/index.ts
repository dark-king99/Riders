export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface LocationFix extends GeoPoint {
  heading: number;
  speedKmh: number;
  /** Horizontal accuracy in meters, when the source reports it. */
  accuracy?: number;
  timestamp: number;
}

export type RiderAvailability = 'online' | 'offline';

/** Source currently feeding position data. */
export type GpsSource = 'device' | 'tracker';

/** Identity of an external GPS tracker mounted on the motorcycle. */
export interface GpsDeviceInfo {
  id: string;
  name: string;
  model: string;
  protocol: 'nmea0183' | 'fused';
}

export type GpsConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

/** Live health of the GPS link, shown on the dashboard. */
export interface GpsDeviceStatus {
  state: GpsConnectionState;
  source: GpsSource;
  device: GpsDeviceInfo | null;
  satellites: number;
  /** Horizontal dilution of precision — lower is better. */
  hdop: number | null;
  lastSentenceAt: number | null;
  error: string | null;
}

// ---------------------------------------------------------------------------
// Accounts & profiles (linked to the LibPay super app)
// ---------------------------------------------------------------------------

export type AccountRole = 'rider' | 'customer';

/** Identity issued by the LibPay super app / backend. */
export interface Account {
  id: string;
  fullName: string;
  phone: string;
  roles: AccountRole[];
  /** Wallet/account id inside the LibPay super app. */
  libpayAccountId: string;
  photoUrl?: string;
}

export interface AuthSession {
  token: string;
  account: Account;
  expiresAt?: number;
}

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface Motorcycle {
  make: string;
  model: string;
  year?: string;
  color: string;
  plateNumber: string;
}

/** Motorcyclist profile, joined to the super-app account. */
export interface RiderProfile {
  accountId: string;
  libpayAccountId: string;
  fullName: string;
  phone: string;
  photoUrl?: string;
  rating: number;
  totalDeliveries: number;
  memberSince: string;
  verification: VerificationStatus;
  licenseNumber: string;
  motorcycle: Motorcycle;
  commissionRate: number;
}

export interface Wallet {
  balance: number;
  currency: string;
  libpayAccountId: string;
}

/** A rider a customer can pick for a delivery. */
export interface NearbyRider {
  id: string;
  fullName: string;
  rating: number;
  totalDeliveries: number;
  distanceKm: number;
  motorcycle: Pick<Motorcycle, 'make' | 'model' | 'plateNumber' | 'color'>;
  location: GeoPoint;
  photoUrl?: string;
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

/** Lifecycle of a delivery. */
export type DeliveryStatus =
  | 'searching' // customer created it, dispatch is finding a rider
  | 'pending' // offered to a rider, awaiting accept/decline
  | 'accepted' // rider accepted, heading to pickup
  | 'picked_up' // package collected from sender
  | 'in_transit' // on the way to the drop-off
  | 'delivered' // handed over, awaiting payment settlement
  | 'completed' // settled via LibPay
  | 'declined'
  | 'cancelled';

export interface DeliveryStop {
  label: string;
  address: string;
  contactName: string;
  contactPhone: string;
  point: GeoPoint;
}

/** Fare/commission breakdown returned by the pricing endpoint. */
export interface DeliveryQuote {
  distanceKm: number;
  /** Total delivery fee charged to the customer. */
  fee: number;
  /** Rider's share of the fee. */
  riderCommission: number;
  /** Platform's share of the fee. */
  platformCommission: number;
  currency: string;
  etaMinutes: number;
}

export type PaymentMethod = 'libpay' | 'cash';
export type PaymentStatus = 'unpaid' | 'authorized' | 'paid' | 'refunded' | 'failed';

/** Summary of the rider assigned to a delivery (customer's view). */
export interface AssignedRider {
  id: string;
  fullName: string;
  phone: string;
  rating: number;
  plateNumber: string;
  photoUrl?: string;
}

export interface Delivery {
  id: string;
  createdAt: number;
  status: DeliveryStatus;
  pickup: DeliveryStop;
  dropoff: DeliveryStop;
  distanceKm: number;
  fee: number;
  riderCommission: number;
  platformCommission: number;
  currency: string;
  packageNote: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  customerId: string;
  rider: AssignedRider | null;
  /** Set when the customer requested a specific rider. */
  requestedRiderId?: string;
  paymentTransactionId?: string;
  completedAt?: number;
}

/** Dispatch offer pushed to a rider over the realtime channel. */
export interface DeliveryRequest {
  id: string;
  createdAt: number;
  pickup: DeliveryStop;
  dropoff: DeliveryStop;
  distanceKm: number;
  fee: number;
  riderCommission: number;
  packageNote: string;
  /** Seconds the rider has to respond before the offer expires. */
  expiresInSeconds: number;
  /** True when the customer asked for this rider specifically. */
  directRequest?: boolean;
}

export interface ActiveDelivery extends DeliveryRequest {
  status: DeliveryStatus;
  acceptedAt: number;
  paymentMethod?: PaymentMethod;
}

export interface PaymentResult {
  success: boolean;
  transactionId?: string;
  amount: number;
  method: PaymentMethod;
  error?: string;
}

export interface CompletedDelivery {
  id: string;
  completedAt: number;
  fee: number;
  commissionEarned: number;
  distanceKm: number;
  dropoffAddress: string;
  paymentTransactionId?: string;
}

export interface EarningsSummary {
  todayTotal: number;
  deliveriesToday: number;
  weekTotal: number;
  commissionRate: number;
}

// ---------------------------------------------------------------------------
// Realtime events
// ---------------------------------------------------------------------------

/** Envelope for every message on the realtime channel. */
export interface RealtimeEnvelope<T = unknown> {
  topic: string;
  event: string;
  data: T;
}

export interface RiderLocationEvent {
  riderId: string;
  fix: LocationFix;
}

export interface DeliveryStatusEvent {
  deliveryId: string;
  status: DeliveryStatus;
  delivery?: Delivery;
}
