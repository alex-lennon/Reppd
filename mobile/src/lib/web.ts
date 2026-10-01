import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

const siteUrl = process.env.EXPO_PUBLIC_REPPD_SITE_URL || 'https://www.reppd.xyz';

export function bookingUrl(sessionId: string, startsAt: string) {
  const url = new URL(`/book/${encodeURIComponent(sessionId)}`, siteUrl);
  url.searchParams.set('start', startsAt);
  return url.toString();
}

export async function openReppdPath(path: string) {
  const url = new URL(path.startsWith('/') ? path : `/${path}`, siteUrl).toString();
  if (Platform.OS === 'web') await Linking.openURL(url);
  else await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN });
}
