/**
 * Minimal NMEA 0183 parser for the sentences hardware GPS trackers
 * emit over serial/Bluetooth: GGA (fix, satellites, HDOP) and
 * RMC (position, speed, course).
 */

export interface NmeaData {
  latitude?: number;
  longitude?: number;
  /** Speed over ground in km/h (from RMC, knots → km/h). */
  speedKmh?: number;
  /** Course over ground in degrees (from RMC). */
  heading?: number;
  satellites?: number;
  hdop?: number;
  /** False when the device reports no valid fix. */
  hasFix?: boolean;
}

/** XOR of all characters between '$' and '*', as NMEA requires. */
export function nmeaChecksum(payload: string): string {
  let sum = 0;
  for (let i = 0; i < payload.length; i++) {
    sum ^= payload.charCodeAt(i);
  }
  return sum.toString(16).toUpperCase().padStart(2, '0');
}

/** ddmm.mmmm / dddmm.mmmm → signed decimal degrees. */
function parseCoordinate(value: string, hemisphere: string): number | undefined {
  if (!value || !hemisphere) {
    return undefined;
  }
  const dot = value.indexOf('.');
  const degDigits = dot - 2; // minutes always take 2 digits before the dot
  if (degDigits < 1) {
    return undefined;
  }
  const degrees = parseInt(value.slice(0, degDigits), 10);
  const minutes = parseFloat(value.slice(degDigits));
  if (Number.isNaN(degrees) || Number.isNaN(minutes)) {
    return undefined;
  }
  const decimal = degrees + minutes / 60;
  return hemisphere === 'S' || hemisphere === 'W' ? -decimal : decimal;
}

function parseNumber(value: string): number | undefined {
  if (!value) {
    return undefined;
  }
  const n = parseFloat(value);
  return Number.isNaN(n) ? undefined : n;
}

/**
 * Parses a single NMEA sentence. Returns null for unsupported
 * sentence types, malformed input, or checksum failures.
 * Accepts any talker id (GP, GN, GL, BD…).
 */
export function parseNmeaSentence(raw: string): NmeaData | null {
  const sentence = raw.trim();
  if (!sentence.startsWith('$')) {
    return null;
  }
  const starIndex = sentence.lastIndexOf('*');
  if (starIndex === -1 || starIndex + 3 > sentence.length) {
    return null;
  }
  const payload = sentence.slice(1, starIndex);
  const checksum = sentence.slice(starIndex + 1, starIndex + 3).toUpperCase();
  if (nmeaChecksum(payload) !== checksum) {
    return null;
  }

  const fields = payload.split(',');
  const type = fields[0].slice(2); // strip talker id

  if (type === 'GGA') {
    // GGA: time, lat, N/S, lon, E/W, fixQuality, numSats, hdop, alt, ...
    const fixQuality = parseNumber(fields[6]);
    return {
      latitude: parseCoordinate(fields[2], fields[3]),
      longitude: parseCoordinate(fields[4], fields[5]),
      satellites: parseNumber(fields[7]),
      hdop: parseNumber(fields[8]),
      hasFix: fixQuality !== undefined && fixQuality > 0,
    };
  }

  if (type === 'RMC') {
    // RMC: time, status(A/V), lat, N/S, lon, E/W, speedKnots, course, date, ...
    const valid = fields[2] === 'A';
    const speedKnots = parseNumber(fields[7]);
    return {
      latitude: parseCoordinate(fields[3], fields[4]),
      longitude: parseCoordinate(fields[5], fields[6]),
      speedKmh: speedKnots !== undefined ? speedKnots * 1.852 : undefined,
      heading: parseNumber(fields[8]),
      hasFix: valid,
    };
  }

  return null;
}
