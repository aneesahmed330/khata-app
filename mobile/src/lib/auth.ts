import { clearCache } from './api';
import * as Keychain from 'react-native-keychain';

// Same purpose as the web app's httpOnly cookie, but a native app has no
// cookie jar of its own — react-native-keychain stores the JWT in the
// platform's secure storage (Android Keystore-backed EncryptedSharedPreferences)
// instead. One service name, one generic-password entry: the token is the
// password field, username is unused (set to a constant).
const SERVICE = 'com.anees.khatamobile.session';
const USERNAME = 'khata';

export async function getToken(): Promise<string | null> {
  const creds = await Keychain.getGenericPassword({ service: SERVICE });
  return creds ? creds.password : null;
}

export async function setToken(token: string): Promise<void> {
  await Keychain.setGenericPassword(USERNAME, token, { service: SERVICE });
}

export async function clearToken(): Promise<void> {
  await Keychain.resetGenericPassword({ service: SERVICE });
  await clearCache();
}
