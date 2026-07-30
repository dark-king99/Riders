import React, {memo, useCallback, useMemo, useRef, useState} from 'react';
import {
  Animated,
  Image,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import {MAP_TILES} from '../config';
import {colors, radius, spacing, typography} from '../theme';
import type {GeoPoint, LocationFix} from '../types';
import {Pulse} from './motion';

/**
 * Live GPS map — a self-contained Web-Mercator slippy map rendered from
 * raster tiles (street or satellite), with no native map dependency so
 * it runs anywhere the RN module is embedded.
 *
 * Features: live subject marker with heading + motion pulse, accuracy
 * ring, extra pins (pickup/drop-off), drag to pan, zoom controls,
 * follow-me mode and a street/satellite layer toggle.
 */

const TILE_SIZE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;

export type MapLayer = 'street' | 'satellite';

export interface MapPin {
  id: string;
  point: GeoPoint;
  color: string;
  label?: string;
}

interface LiveMapProps {
  /** Live position of the tracked subject (rider). */
  fix: LocationFix | null;
  /** Fallback center before the first fix arrives. */
  fallbackCenter?: GeoPoint;
  pins?: MapPin[];
  initialZoom?: number;
  initialLayer?: MapLayer;
  style?: ViewStyle;
}

// -- Web Mercator projection -------------------------------------------------

function lonToWorldX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * TILE_SIZE * 2 ** zoom;
}

function latToWorldY(lat: number, zoom: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const r = (clamped * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE_SIZE * 2 ** zoom
  );
}

function worldToLon(x: number, zoom: number): number {
  return (x / (TILE_SIZE * 2 ** zoom)) * 360 - 180;
}

function worldToLat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / (TILE_SIZE * 2 ** zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

function tileUrl(layer: MapLayer, z: number, x: number, y: number): string {
  return MAP_TILES[layer].urlTemplate
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y));
}

// -- Tile --------------------------------------------------------------------

const Tile = memo(function Tile({
  uri,
  left,
  top,
}: {
  uri: string;
  left: number;
  top: number;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  return (
    <Animated.View style={[styles.tile, {left, top, opacity}]}>
      <Image
        source={{uri}}
        style={styles.tileImage}
        onLoad={() =>
          Animated.timing(opacity, {toValue: 1, duration: 180, useNativeDriver: true}).start()
        }
      />
    </Animated.View>
  );
});

// -- Map ---------------------------------------------------------------------

const DEFAULT_CENTER: GeoPoint = {latitude: 6.3005, longitude: -10.7969}; // Monrovia

export function LiveMap({
  fix,
  fallbackCenter,
  pins = [],
  initialZoom = 16,
  initialLayer = 'street',
  style,
}: LiveMapProps) {
  const [layer, setLayer] = useState<MapLayer>(initialLayer);
  const [zoom, setZoom] = useState(initialZoom);
  const [following, setFollowing] = useState(true);
  const [viewport, setViewport] = useState({width: 0, height: 0});
  const [manualCenter, setManualCenter] = useState<GeoPoint | null>(null);

  const subject: GeoPoint | null = fix ?? null;
  const center: GeoPoint =
    (following ? subject : manualCenter) ??
    manualCenter ??
    subject ??
    fallbackCenter ??
    DEFAULT_CENTER;

  // Pan state kept in refs so the responder never goes stale.
  const centerRef = useRef(center);
  centerRef.current = center;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panStart = useRef({x: 0, y: 0});

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        panStart.current = {
          x: lonToWorldX(centerRef.current.longitude, zoomRef.current),
          y: latToWorldY(centerRef.current.latitude, zoomRef.current),
        };
      },
      onPanResponderMove: (_e, g) => {
        setFollowing(false);
        setManualCenter({
          longitude: worldToLon(panStart.current.x - g.dx, zoomRef.current),
          latitude: worldToLat(panStart.current.y - g.dy, zoomRef.current),
        });
      },
    }),
  ).current;

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const {width, height} = e.nativeEvent.layout;
    setViewport({width, height});
  }, []);

  const changeZoom = (delta: number) => {
    setZoom(z => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + delta)));
  };

  const recenter = () => {
    setManualCenter(null);
    setFollowing(true);
  };

  // World-pixel coordinates of the viewport's top-left corner.
  const topLeft = useMemo(() => {
    return {
      x: lonToWorldX(center.longitude, zoom) - viewport.width / 2,
      y: latToWorldY(center.latitude, zoom) - viewport.height / 2,
    };
  }, [center.latitude, center.longitude, zoom, viewport.width, viewport.height]);

  const toScreen = useCallback(
    (point: GeoPoint) => ({
      x: lonToWorldX(point.longitude, zoom) - topLeft.x,
      y: latToWorldY(point.latitude, zoom) - topLeft.y,
    }),
    [zoom, topLeft.x, topLeft.y],
  );

  // Visible tile grid.
  const tiles = useMemo(() => {
    if (!viewport.width || !viewport.height) {
      return [];
    }
    const maxTile = 2 ** zoom;
    const first = {
      x: Math.floor(topLeft.x / TILE_SIZE),
      y: Math.floor(topLeft.y / TILE_SIZE),
    };
    const last = {
      x: Math.floor((topLeft.x + viewport.width) / TILE_SIZE),
      y: Math.floor((topLeft.y + viewport.height) / TILE_SIZE),
    };
    const result: {key: string; uri: string; left: number; top: number}[] = [];
    for (let tx = first.x; tx <= last.x; tx++) {
      for (let ty = first.y; ty <= last.y; ty++) {
        if (ty < 0 || ty >= maxTile) {
          continue;
        }
        const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
        result.push({
          key: `${layer}/${zoom}/${tx}/${ty}`,
          uri: tileUrl(layer, zoom, wrappedX, ty),
          left: tx * TILE_SIZE - topLeft.x,
          top: ty * TILE_SIZE - topLeft.y,
        });
      }
    }
    return result;
  }, [layer, zoom, topLeft.x, topLeft.y, viewport.width, viewport.height]);

  const moving = (fix?.speedKmh ?? 0) > 1.5;
  const subjectScreen = subject ? toScreen(subject) : null;
  const accuracyRadius =
    fix?.accuracy && subject
      ? Math.min(140, fix.accuracy / metersPerPixel(subject.latitude, zoom))
      : 0;

  return (
    <View style={[styles.container, style]} onLayout={onLayout}>
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers}>
        {tiles.map(t => (
          <Tile key={t.key} uri={t.uri} left={t.left} top={t.top} />
        ))}

        {/* Pickup / drop-off pins */}
        {pins.map(pin => {
          const p = toScreen(pin.point);
          return (
            <View key={pin.id} style={[styles.pin, {left: p.x, top: p.y}]}>
              <View style={[styles.pinDot, {backgroundColor: pin.color}]} />
              {pin.label ? (
                <View style={styles.pinLabelWrap}>
                  <Text style={styles.pinLabel}>{pin.label}</Text>
                </View>
              ) : null}
            </View>
          );
        })}

        {/* Live subject marker: accuracy ring + pulse + heading arrow */}
        {subjectScreen && (
          <>
            {accuracyRadius > 8 && (
              <View
                pointerEvents="none"
                style={[
                  styles.accuracy,
                  {
                    left: subjectScreen.x - accuracyRadius,
                    top: subjectScreen.y - accuracyRadius,
                    width: accuracyRadius * 2,
                    height: accuracyRadius * 2,
                    borderRadius: accuracyRadius,
                  },
                ]}
              />
            )}
            <View
              pointerEvents="none"
              style={[styles.subject, {left: subjectScreen.x, top: subjectScreen.y}]}>
              <Pulse color={colors.primary} size={18} active={moving} />
              <View
                style={[
                  styles.subjectArrowWrap,
                  {transform: [{rotate: `${fix?.heading ?? 0}deg`}]},
                ]}>
                <View style={styles.subjectArrow} />
              </View>
              <View style={styles.subjectDot} />
            </View>
          </>
        )}
      </View>

      {/* Layer toggle */}
      <View style={styles.layerToggle}>
        {(['street', 'satellite'] as MapLayer[]).map(l => (
          <TouchableOpacity
            key={l}
            onPress={() => setLayer(l)}
            style={[styles.layerButton, layer === l && styles.layerButtonActive]}>
            <Text style={[styles.layerLabel, layer === l && styles.layerLabelActive]}>
              {l === 'street' ? 'Map' : 'Satellite'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Zoom + recenter controls */}
      <View style={styles.controls}>
        <TouchableOpacity style={styles.controlButton} onPress={() => changeZoom(1)}>
          <Text style={styles.controlGlyph}>+</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.controlButton} onPress={() => changeZoom(-1)}>
          <Text style={styles.controlGlyph}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.controlButton, following && styles.controlButtonActive]}
          onPress={recenter}>
          <Text style={[styles.controlGlyph, following && styles.controlGlyphActive]}>◉</Text>
        </TouchableOpacity>
      </View>

      {/* Live telemetry strip */}
      {fix && (
        <View style={styles.telemetry}>
          <View style={[styles.stateDot, {backgroundColor: moving ? colors.success : colors.warning}]} />
          <Text style={styles.telemetryText}>
            {moving ? `Moving · ${fix.speedKmh.toFixed(0)} km/h` : 'Stationary'} ·{' '}
            {fix.latitude.toFixed(5)}, {fix.longitude.toFixed(5)}
          </Text>
        </View>
      )}

      <Text style={styles.attribution}>{MAP_TILES[layer].attribution}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#DDE3EA',
    borderRadius: radius.lg,
  },
  tile: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  tileImage: {
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  pin: {
    position: 'absolute',
    alignItems: 'center',
    marginLeft: -8,
    marginTop: -8,
  },
  pinDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: {width: 0, height: 1},
  },
  pinLabelWrap: {
    marginTop: 2,
    backgroundColor: 'rgba(16,20,24,0.78)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  pinLabel: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  accuracy: {
    position: 'absolute',
    backgroundColor: 'rgba(26,115,232,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(26,115,232,0.35)',
  },
  subject: {
    position: 'absolute',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectDot: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 1},
  },
  subjectArrowWrap: {
    position: 'absolute',
    width: 44,
    height: 44,
    alignItems: 'center',
  },
  subjectArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: colors.primary,
  },
  layerToggle: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: radius.sm,
    padding: 3,
    gap: 3,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 2},
  },
  layerButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm - 3,
  },
  layerButtonActive: {
    backgroundColor: colors.textPrimary,
  },
  layerLabel: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  layerLabelActive: {
    color: '#FFFFFF',
  },
  controls: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.xl + 28,
    gap: spacing.sm,
  },
  controlButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 2},
  },
  controlButtonActive: {
    backgroundColor: colors.primary,
  },
  controlGlyph: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  controlGlyphActive: {
    color: '#FFFFFF',
  },
  telemetry: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 2},
  },
  stateDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  telemetryText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  attribution: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.xs,
    fontSize: 9,
    color: 'rgba(16,20,24,0.65)',
    backgroundColor: 'rgba(255,255,255,0.6)',
    paddingHorizontal: 4,
    borderRadius: 3,
  },
});
