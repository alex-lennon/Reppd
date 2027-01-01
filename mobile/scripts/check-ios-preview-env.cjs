'use strict';

// A read-only preflight against origins verified independently in the project
// dashboards. It never prints values, contacts providers, or changes EAS.
function httpsOrigin(value) {
  if (typeof value !== 'string' || !value || value.trim() !== value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        ![url.origin, url.origin + '/'].includes(value) ||
        !url.hostname.includes('.') || url.hostname.endsWith('.localhost') ||
        /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function checkIosPreviewEnvironment(env, verified) {
  const blockers = [];
  const expectedSite = httpsOrigin(verified?.previewSite);
  const expectedDb = httpsOrigin(verified?.previewSupabase);
  const productionDb = httpsOrigin(verified?.productionSupabase);
  const liveSites = new Set(['https://www.reppd.xyz', 'https://reppd.xyz']);

  if (!expectedSite || liveSites.has(expectedSite) || expectedSite === expectedDb) {
    blockers.push('Supply an independently verified HTTPS preview website origin, separate from live and preview Supabase.');
  }
  if (!expectedDb || !productionDb || expectedDb === productionDb) {
    blockers.push('Supply independently verified, distinct HTTPS preview and production Supabase origins.');
  }
  if (!expectedSite || httpsOrigin(env.EXPO_PUBLIC_REPPD_SITE_URL) !== expectedSite) {
    blockers.push('EXPO_PUBLIC_REPPD_SITE_URL must explicitly match the verified preview website.');
  }
  if (!expectedDb || httpsOrigin(env.EXPO_PUBLIC_SUPABASE_URL) !== expectedDb) {
    blockers.push('EXPO_PUBLIC_SUPABASE_URL must match the verified preview Supabase project.');
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '')) {
    blockers.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must use a Supabase publishable key.');
  }
  if (!['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS)) {
    blockers.push('Keep EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS off for this preview.');
  }
  if (!['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION)) {
    blockers.push('Keep EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION off for this preview.');
  }
  if (!['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES)) {
    blockers.push('Keep EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES off for this preview.');
  }
  if (!['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT)) {
    blockers.push('Keep EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT off for this preview.');
  }
  if (!['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE)) {
    blockers.push('Keep EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE off for this preview.');
  }
  return blockers;
}

if (require.main === module) {
  const env = process.env;
  const [first, previewSupabase, productionSupabase] = process.argv.slice(2);
  const isHook = first === '--eas-hook';
  if (isHook && env.EAS_BUILD_PROFILE !== 'testflight') {
    // The note RPC is not deployed or approved for any store build.
    if (env.EAS_BUILD_PROFILE === 'production' && !['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES)) {
      console.error('Not ready: Keep EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES off for production.');
      process.exit(1);
    }
    if (env.EAS_BUILD_PROFILE === 'production' && !['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT)) {
      console.error('Not ready: Keep EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT off for production.');
      process.exit(1);
    }
    if (env.EAS_BUILD_PROFILE === 'production' && !['false', undefined].includes(env.EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE)) {
      console.error('Not ready: Keep EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE off for production.');
      process.exit(1);
    }
    process.exit(0);
  }
  const verified = isHook ? {
    previewSite: env.REPPD_VERIFIED_PREVIEW_SITE_ORIGIN,
    previewSupabase: env.REPPD_VERIFIED_PREVIEW_SUPABASE_ORIGIN,
    productionSupabase: env.REPPD_VERIFIED_PRODUCTION_SUPABASE_ORIGIN,
  } : { previewSite: first, previewSupabase, productionSupabase };
  const blockers = checkIosPreviewEnvironment(env, verified);
  if (blockers.length > 0) {
    for (const blocker of blockers) console.error(`Not ready: ${blocker}`);
    process.exitCode = 1;
  } else {
    console.log('Preview public settings match the supplied origins. Verify key ownership, Stripe test mode, and the signed build separately.');
  }
}

module.exports = { checkIosPreviewEnvironment };
