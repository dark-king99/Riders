import * as Location from 'expo-location';
import {CONFIG} from '../config';
import type {GpsDeviceStatus, GpsSource, LocationFix} from '../types';
import {parseNmeaSentence} from './gps/nmea';
import type {GpsTransport} from './gps/transport';

export type LocationListener = (fix: LocationFix) => void;
export type DeviceStatusListener = (status: GpsDeviceStatus) => void;

/**
 * Live GPS tracking for the motorcycle.
 *
 * Default source is the phone's own GNSS receiver via expo-location
 * (fused, high-accuracy, works moving or stationary). Riders with an
 * external hardware tracker can switch the source to an NMEA transport
 * (`useTrackerTransport`); the same `LocationFix` / `GpsDeviceStatus`
 * streams feed the UI and the dispatch uplink either way.
 */
class GpsService {
  private listeners = new Set<LocationListener>();
  private statusListeners = new Set<DeviceStatusListener>();

  private deviceSubscription: Location.LocationSubscription | null = null;
  private trackerTransport: GpsTransport | null = null;
  private source: GpsSource = 'device';

  private status: GpsDeviceStatus = {
    state: 'disconnected',
    source: 'device',
    device: null,
    satellites: 0,
    hdop: null,
    lastSentenceAt: null,
    error: null,
  };

  /** Last known position; null until the first real fix arrives. */
  private current: LocationFix | null = null;

  get lastFix(): LocationFix | null {
    return this.current;
  }

  get deviceStatus(): GpsDeviceStatus {
    return this.status;
  }

  get isTracking(): boolean {
    return this.status.state === 'connected' || this.status.state === 'connecting';
  }

  subscribe(listener: LocationListener): () => void {
    this.listeners.add(listener);
    if (this.current) {
      listener(this.current);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeDeviceStatus(listener: DeviceStatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  /**
   * Route position data through an external NMEA tracker instead of the
   * phone. Pass null to return to the built-in receiver.
   */
  async useTrackerTransport(transport: GpsTransport | null): Promise<void> {
    const wasTracking = this.isTracking;
    await this.stop();
    this.trackerTransport = transport;
    this.source = transport ? 'tracker' : 'device';
    this.setStatus({source: this.source});
    if (wasTracking) {
      await this.start();
    }
  }

  /** Start streaming fixes from the active source. */
  async start(): Promise<void> {
    if (this.isTracking) {
      return;
    }
    this.setStatus({state: 'connecting', error: null});
    try {
      if (this.source === 'tracker' && this.trackerTransport) {
        await this.startTracker(this.trackerTransport);
      } else {
        await this.startDeviceGps();
      }
    } catch (e) {
      this.setStatus({
        state: 'error',
        error: e instanceof Error ? e.message : 'Could not start GPS',
      });
    }
  }

  /** Stop streaming and release the source. */
  async stop(): Promise<void> {
    this.deviceSubscription?.remove();
    this.deviceSubscription = null;
    if (this.trackerTransport) {
      await this.trackerTransport.disconnect();
    }
    this.setStatus({state: 'disconnected', error: null, satellites: 0, hdop: null});
    if (this.current) {
      this.current = {...this.current, speedKmh: 0, timestamp: Date.now()};
      this.emitFix(this.current);
    }
  }

  // -- device (phone GNSS) --------------------------------------------------

  private async startDeviceGps(): Promise<void> {
    const {status} = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Location permission denied — enable it in Settings');
    }

    this.deviceSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: CONFIG.GPS_INTERVAL_MS,
        distanceInterval: CONFIG.GPS_DISTANCE_INTERVAL_M,
      },
      position => this.handleDevicePosition(position),
    );

    this.setStatus({
      state: 'connected',
      source: 'device',
      device: {
        id: 'device-gnss',
        name: 'Phone GPS',
        model: 'Fused GNSS',
        protocol: 'fused',
      },
    });

    // Seed the stream immediately so the map has a position before the
    // first watch callback (which can take a few seconds outdoors).
    const last = await Location.getLastKnownPositionAsync();
    if (last && !this.current) {
      this.handleDevicePosition(last);
    }
  }

  private handleDevicePosition(position: Location.LocationObject): void {
    const {coords, timestamp} = position;
    this.setStatus({lastSentenceAt: Date.now()});
    this.current = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      heading: coords.heading != null && coords.heading >= 0 ? coords.heading : this.current?.heading ?? 0,
      speedKmh: coords.speed != null && coords.speed >= 0 ? coords.speed * 3.6 : 0,
      accuracy: coords.accuracy ?? undefined,
      timestamp: timestamp ?? Date.now(),
    };
    this.emitFix(this.current);
  }

  // -- external NMEA tracker ------------------------------------------------

  private async startTracker(transport: GpsTransport): Promise<void> {
    const device = await transport.connect({
      onSentence: sentence => this.handleSentence(sentence),
      onDisconnect: error =>
        this.setStatus({
          state: error ? 'error' : 'disconnected',
          error: error ?? null,
        }),
    });
    this.setStatus({state: 'connected', source: 'tracker', device});
  }

  private handleSentence(raw: string): void {
    const data = parseNmeaSentence(raw);
    if (!data) {
      return; // unsupported sentence or failed checksum — ignore
    }

    this.setStatus({
      lastSentenceAt: Date.now(),
      ...(data.satellites !== undefined ? {satellites: data.satellites} : null),
      ...(data.hdop !== undefined ? {hdop: data.hdop} : null),
    });

    if (data.hasFix === false || data.latitude === undefined || data.longitude === undefined) {
      return;
    }

    this.current = {
      latitude: data.latitude,
      longitude: data.longitude,
      heading: data.heading ?? this.current?.heading ?? 0,
      speedKmh: data.speedKmh ?? this.current?.speedKmh ?? 0,
      timestamp: Date.now(),
    };
    this.emitFix(this.current);
  }

  private emitFix(fix: LocationFix): void {
    this.listeners.forEach(l => l(fix));
  }

  private setStatus(patch: Partial<GpsDeviceStatus>): void {
    this.status = {...this.status, ...patch};
    this.statusListeners.forEach(l => l(this.status));
  }
}

export const locationService = new GpsService();
