/**
 * App-wide configuration for the rider/customer delivery module.
 *
 * All backend endpoints are driven by environment variables so the same
 * build can point at staging or production. When embedded in the LibPay
 * super app the host injects these at launch (remote config / launch
 * props); standalone builds read them from EXPO_PUBLIC_* env vars.
 */

// Metro inlines EXPO_PUBLIC_* env vars at build time.
declare const process: {env: Record<string, string | undefined>} | undefined;

const env: Record<string, string | undefined> =
  (typeof process !== 'undefined' && process ? process.env : undefined) ?? {};

export const CONFIG = {
  /**
   * Preview mode: no backend yet — an on-device simulated backend
   * (src/preview/) serves the whole API contract so the app is fully
   * explorable. Automatically ON while EXPO_PUBLIC_API_URL is unset;
   * force with EXPO_PUBLIC_PREVIEW_MODE=true|false.
   */
  PREVIEW_MODE:
    (env.EXPO_PUBLIC_PREVIEW_MODE ?? (env.EXPO_PUBLIC_API_URL ? 'false' : 'true')) === 'true',
  /** Base URL of the delivery backend REST API. */
  API_BASE_URL: env.EXPO_PUBLIC_API_URL ?? 'https://api.libpay-riders.com/v1',
  /** WebSocket endpoint for realtime dispatch, tracking and delivery events. */
  REALTIME_URL: env.EXPO_PUBLIC_REALTIME_URL ?? 'wss://realtime.libpay-riders.com/v1',
  /** Share of each delivery fee the rider keeps (0..1). Server value wins when present. */
  COMMISSION_RATE: 0.8,
  /** Currency code displayed across the app. */
  CURRENCY: 'LRD',
  /** How long a rider has to respond to an incoming request. */
  REQUEST_TIMEOUT_SECONDS: 30,
  /** Minimum interval between GPS fixes pushed to the UI/backend. */
  GPS_INTERVAL_MS: 2000,
  /** Minimum movement (meters) before a new fix is emitted. */
  GPS_DISTANCE_INTERVAL_M: 3,
  /** How often the rider's position is reported to the backend while online. */
  LOCATION_REPORT_INTERVAL_MS: 5000,
  /** Timeout for REST requests. */
  HTTP_TIMEOUT_MS: 15000,
} as const;

/** Slippy-map tile sources for the live map (street + satellite). */
export const MAP_TILES = {
  street: {
    urlTemplate:
      env.EXPO_PUBLIC_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
  },
  satellite: {
    urlTemplate:
      env.EXPO_PUBLIC_SATELLITE_TILE_URL ??
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery © Esri & partners',
  },
} as const;

export function formatMoney(amount: number, currency: string = CONFIG.CURRENCY): string {
  return `${currency} ${amount.toFixed(2)}`;
}
