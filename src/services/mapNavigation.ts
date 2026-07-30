import {Linking, Platform} from 'react-native';
import type {GeoPoint} from '../types';

/**
 * Opens the platform's maps app with turn-by-turn directions to the
 * given point. Falls back to Google Maps web URL if the native scheme
 * cannot be opened.
 */
export async function navigateTo(point: GeoPoint, label: string): Promise<void> {
  const {latitude, longitude} = point;
  const encodedLabel = encodeURIComponent(label);
  const nativeUrl = Platform.select({
    ios: `maps://app?daddr=${latitude},${longitude}&q=${encodedLabel}`,
    android: `google.navigation:q=${latitude},${longitude}`,
    default: `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`,
  });
  const webFallback = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;

  try {
    const supported = await Linking.canOpenURL(nativeUrl);
    await Linking.openURL(supported ? nativeUrl : webFallback);
  } catch {
    await Linking.openURL(webFallback);
  }
}
