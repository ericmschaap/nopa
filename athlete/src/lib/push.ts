// The training-day push on the web (#40): a service worker and a push subscription. Native builds will
// use their own notifications later; there this reports "unsupported".
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getPushPrefs, removePushSubscription, savePushSubscription, setPushPrefs, vapidPublicKey, type PushPrefs } from './api';
import { config } from './config';

export type NudgeState = 'unsupported' | 'needs-home-screen' | 'off' | 'on' | 'blocked';
const KEY = 'nopa.nudgeEndpoint.v1';

function base64UrlToBytes(s: string): Uint8Array {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** iPhones and iPads only allow web push for sites added to the home screen. */
function isIosBrowserTab(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && !nav.standalone && !window.matchMedia('(display-mode: standalone)').matches;
}

function supported(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined'
    && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // sw.js sits next to index.html, so it works under a sub-path such as /nopa/app/.
  const base = new URL('.', window.location.href);
  return navigator.serviceWorker.register(new URL('sw.js', base).href, { scope: base.pathname });
}

export async function nudgeState(): Promise<NudgeState> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && isIosBrowserTab()) return 'needs-home-screen';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration(new URL('.', window.location.href).pathname);
  const sub = await reg?.pushManager.getSubscription();
  return sub && (await AsyncStorage.getItem(KEY)) === sub.endpoint ? 'on' : 'off';
}

export async function turnNudgeOn(): Promise<NudgeState> {
  if (!supported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  // A key set at build time wins (local development); otherwise the server's.
  const key = config.vapidPublicKey || (await vapidPublicKey());
  if (!key) throw new Error('nudge_not_ready');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) as BufferSource }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await savePushSubscription({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }, Intl.DateTimeFormat().resolvedOptions().timeZone);
  await AsyncStorage.setItem(KEY, json.endpoint);
  return 'on';
}

export async function turnNudgeOff(): Promise<NudgeState> {
  if (!supported()) return 'unsupported';
  const reg = await navigator.serviceWorker.getRegistration(new URL('.', window.location.href).pathname);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await removePushSubscription(sub.endpoint);
    await sub.unsubscribe();
  }
  await AsyncStorage.removeItem(KEY);
  return 'off';
}

/** The hour and lock-screen setting of this device's push; null when push is off here. */
export async function pushPrefs(): Promise<PushPrefs | null> {
  const endpoint = await AsyncStorage.getItem(KEY);
  return endpoint ? getPushPrefs(endpoint) : null;
}

export async function savePushPrefs(prefs: PushPrefs): Promise<void> {
  const endpoint = await AsyncStorage.getItem(KEY);
  if (!endpoint) throw new Error('push_off');
  await setPushPrefs(endpoint, prefs);
}
