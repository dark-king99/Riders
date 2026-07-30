import {Linking} from 'react-native';

/** Open the phone dialer for a pickup/drop-off contact or rider. */
export async function callPhone(phone: string): Promise<void> {
  const url = `tel:${phone.replace(/\s+/g, '')}`;
  try {
    await Linking.openURL(url);
  } catch {
    // Dialer unavailable (e.g. tablet) — nothing sensible to do.
  }
}
