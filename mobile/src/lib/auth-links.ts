import * as Linking from 'expo-linking';

export type AuthRedirectTarget = 'signup-confirmed' | 'update-password';

export function authRedirectUrl(next: AuthRedirectTarget) {
  return Linking.createURL('auth/callback', {
    scheme: 'reppd',
    queryParams: { next },
  });
}
