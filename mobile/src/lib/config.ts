// Production Khata deployment (Vercel) — a release build talks to this
// directly over HTTPS, no `adb reverse`/localhost/emulator-alias needed.
// That's the whole point of a release build: it works standalone, on any
// network, without a dev machine in the loop.
// TODO: move to react-native-config (.env) if a staging URL is ever needed
// alongside this one — hardcoded is fine while there's only one target.
export const API_BASE_URL = 'https://khata-app-nine.vercel.app';

// Google OAuth "Web application" client ID — the SAME client ID as the
// backend's NEXT_PUBLIC_GOOGLE_CLIENT_ID and the web login page's button.
// @react-native-google-signin needs this as `webClientId` to mint an ID
// token the backend can actually verify (the Android client ID alone
// produces a token whose audience is the Android app, not this server).
// Public identifier, not a secret — safe to hardcode like API_BASE_URL.
export const GOOGLE_WEB_CLIENT_ID =
  '576702219434-qnkq9vm0d5if6jd76vij2pr93rkrj8gu.apps.googleusercontent.com';
