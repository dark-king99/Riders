# DL's Metro (Motorcycle Delivery)

React Native + TypeScript delivery module for the LibPay super app, with both
sides of the marketplace in one app:

- **Rider side** — go on duty, receive dispatch offers in realtime, run the
  delivery lifecycle, get the commission settled into the LibPay wallet.
- **Customer side** — request a pickup & delivery (from any nearby motorcyclist
  or a specific one), watch the rider live on the map, pay with LibPay or cash.

Every action goes through the real service/API layer described below, and the
UI surfaces real loading/error states.

## Preview mode (no backend yet)

While `EXPO_PUBLIC_API_URL` is **unset**, the app starts in **preview mode**:
`src/preview/` serves the entire API contract from an on-device simulated
backend (installed behind the API client / realtime boundary, so no
production code references it). The sign-in screen shows a
**"Skip sign-in & explore"** button, dispatch offers arrive while the rider
is online, and customer requests get a simulated motorcyclist that moves on
the live map through the full lifecycle, including payment and wallet
settlement.

Preview switches off automatically the moment you configure a real backend
(or force it with `EXPO_PUBLIC_PREVIEW_MODE=false`).

## Backend contract

Point the app at your backend with env vars (read at build time):

```sh
EXPO_PUBLIC_API_URL=https://api.example.com/v1
EXPO_PUBLIC_REALTIME_URL=wss://realtime.example.com/v1
```

### REST endpoints (`src/api/client.ts` + services)

| Endpoint | Used by |
| --- | --- |
| `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/superapp/exchange`, `POST /auth/logout`, `GET /me` | `services/session.ts` — phone OTP sign-in, or token exchange when embedded in the super app |
| `GET/PATCH /riders/me/profile`, `POST /riders/me/profile/verify` | `services/profileService.ts` — motorcyclist profile (motorcycle, license, verification) joined to the LibPay account |
| `POST /riders/me/availability`, `POST /riders/me/location` | `services/deliveryService.ts` — duty status + location checkpoints |
| `GET /riders/me/deliveries?status=…` | rider history / active-job recovery |
| `POST /deliveries/:id/accept|decline|status|complete|cancel` | delivery lifecycle (server is the source of truth) |
| `POST /deliveries/quote`, `POST /deliveries`, `GET /deliveries/:id` | `services/customerService.ts` — pricing and requests |
| `GET /riders/nearby`, `GET /customers/me/deliveries` | choose-a-rider list, customer history |
| `POST /payments/deliveries/:id/pay` | customer payment (LibPay wallet or cash intent) |
| `GET /wallet`, `POST /wallet/payouts`, `POST /wallet/withdrawals` | `services/libpay.ts` — wallet shared with the super app |

### Realtime channel (`src/api/realtime.ts`)

Single WebSocket with topic pub/sub, auto-reconnect (exponential backoff +
jitter), heartbeat, and re-subscription after reconnect. Message envelope:
`{topic, event, data}`.

| Topic | Events |
| --- | --- |
| `rider.offers` | `offer` (a `DeliveryRequest`), `withdrawn` |
| `rider.location` | `fix` — published upstream by the rider while on duty |
| `delivery.{id}` | `status` (customer's live status), `rider_location` |

## Live GPS map

`src/components/LiveMap.tsx` is a dependency-free Web-Mercator slippy map:

- **Street + satellite layers** (OSM / Esri World Imagery raster tiles,
  overridable via `EXPO_PUBLIC_TILE_URL` / `EXPO_PUBLIC_SATELLITE_TILE_URL`).
- Live marker with heading arrow, motion pulse, moving/stationary telemetry
  strip and GPS-accuracy ring.
- Drag to pan, zoom controls, follow-me mode, pickup/drop-off pins.

Positions come from `services/locationService.ts`: the phone's GNSS receiver
via `expo-location` by default, or an external NMEA 0183 hardware tracker by
implementing `GpsTransport` (`services/gps/transport.ts`) — the bundled parser
(`services/gps/nmea.ts`) handles GGA/RMC with checksum validation.

## Motion

`src/components/motion.tsx` centralizes animation: `MotionView` entrance
presets (fade/slide/scale with stagger delays), `PressableScale` spring
presses, `Pulse` live indicators, and `ScreenTransition` for navigation —
all on the native-driver Animated API.

## Structure

```
src/
  api/          HTTP client (auth, timeouts, typed errors) + realtime socket
  services/     session, profile, rider dispatch, customer, LibPay, GPS
  store/        SessionContext (auth/mode), RiderContext, CustomerContext
  components/   LiveMap, motion primitives, Bento grid, form fields, …
  screens/      rider: Dashboard/Tracking/ActiveDelivery/Earnings/Profile
                customer/: Home (request), Deliveries, Tracking
```

- **No navigation library.** Screens are switched by local state in `App.tsx`
  (with animated transitions) so the Flutter host can mount this module as a
  single RN surface; the host signs the user in via
  `SessionContext.signInWithSuperApp(token)`.
- Config (commission fallback, currency, timeouts, tile URLs) is centralized
  in `src/config.ts`.

## Running

```sh
npm install
npm run typecheck
npm start          # Expo dev server (expo-location powers the live GPS)
```
