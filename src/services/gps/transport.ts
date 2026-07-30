import type {GpsDeviceInfo} from '../../types';

/**
 * Link layer to an external GPS tracker mounted on the motorcycle.
 *
 * A transport owns the physical connection (Bluetooth SPP/BLE, USB
 * serial, or the Flutter host's platform channel) and delivers raw
 * NMEA 0183 sentences upward. To integrate a tracker, implement this
 * interface — e.g. on top of react-native-ble-plx, subscribing to the
 * device's UART/NMEA characteristic and forwarding each line to
 * `onSentence` — and hand it to `locationService.useTrackerTransport`.
 * Nothing above the transport changes.
 */
export interface GpsTransport {
  /** Establish the device link; resolves with the device's identity. */
  connect(handlers: {
    onSentence: (sentence: string) => void;
    onDisconnect: (error?: string) => void;
  }): Promise<GpsDeviceInfo>;
  disconnect(): Promise<void>;
}
