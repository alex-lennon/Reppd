'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { checkIosPreviewEnvironment: check } = require('./check-ios-preview-env.cjs');

const verified = {
  previewSite: 'https://reppd-preview.example.invalid',
  previewSupabase: 'https://preview-db.example.invalid',
  productionSupabase: 'https://production-db.example.invalid',
};
const sample = {
  EXPO_PUBLIC_REPPD_SITE_URL: verified.previewSite,
  EXPO_PUBLIC_SUPABASE_URL: verified.previewSupabase + '/',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
  EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS: 'false',
  EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION: 'false',
  EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: 'false',
};

test('allows explicit verified sandbox settings, with the unreleased feature off', () => {
  assert.deepEqual(check(sample, verified), []);
  assert.deepEqual(check({ ...sample, EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS: undefined, EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION: undefined, EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: undefined }, verified), []);
});

test('blocks missing configuration and refuses the implicit production website fallback', () => {
  assert.notEqual(check({}, verified).length, 0);
  assert.notEqual(check(sample).length, 0);
  for (const website of ['https://www.reppd.xyz', 'https://reppd.xyz']) {
    const errors = check({ ...sample, EXPO_PUBLIC_REPPD_SITE_URL: website }, { ...verified, previewSite: website });
    assert.match(errors.join(' '), /separate from live/);
  }
});

test('blocks production database, invalid origins, or a mismatch', () => {
  assert.match(check({ ...sample, EXPO_PUBLIC_SUPABASE_URL: verified.productionSupabase }, verified).join(' '), /must match/);
  assert.match(check(sample, { ...verified, productionSupabase: verified.previewSupabase }).join(' '), /distinct/);
  for (const site of ['http://127.0.0.1', verified.previewSite + '/call', verified.previewSite + '?key=x',
    'https://name@reppd-preview.example.invalid', 'https://sandbox.localhost']) {
    assert.notEqual(check({ ...sample, EXPO_PUBLIC_REPPD_SITE_URL: site }, { ...verified, previewSite: site }).length, 0);
  }
});

test('blocks elevated keys and flag-on config without printing supplied values', () => {
  const badValue = 'sb_secret_fixture_never_print';
  const result = spawnSync(process.execPath, [
    path.join(__dirname, 'check-ios-preview-env.cjs'), ...Object.values(verified),
  ], { encoding: 'utf8', env: { ...sample, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: badValue, EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS: 'true', EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION: 'true', EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: 'true' } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /publishable key/);
  assert.match(result.stderr, /TRAINING_REQUESTS off/);
  assert.match(result.stderr, /OWNER_COMMISSION off/);
  assert.match(result.stderr, /COACH_NOTES off/);
  assert.doesNotMatch(result.stderr + result.stdout, /fixture_never_print/);
});

const hookArgs = [path.join(__dirname, 'check-ios-preview-env.cjs'), '--eas-hook'];
const worker = {
  ...sample,
  EAS_BUILD_PROFILE: 'testflight',
  REPPD_VERIFIED_PREVIEW_SITE_ORIGIN: verified.previewSite,
  REPPD_VERIFIED_PREVIEW_SUPABASE_ORIGIN: verified.previewSupabase,
  REPPD_VERIFIED_PRODUCTION_SUPABASE_ORIGIN: verified.productionSupabase,
};
const runHook = (env) => spawnSync(process.execPath, hookArgs, { encoding: 'utf8', env });

test('TestFlight worker guard refuses absent, mismatched or production configuration', () => {
  for (const env of [
    { EAS_BUILD_PROFILE: 'testflight' },
    { ...worker, REPPD_VERIFIED_PREVIEW_SITE_ORIGIN: '' },
    { ...worker, EXPO_PUBLIC_REPPD_SITE_URL: 'https://www.reppd.xyz' },
    { ...worker, EXPO_PUBLIC_SUPABASE_URL: verified.productionSupabase },
    { ...worker, EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS: 'true' },
    { ...worker, EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION: 'true' },
    { ...worker, EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: 'true' },
    { ...worker, EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: 'TRUE' },
  ]) {
    assert.equal(runHook(env).status, 1);
  }
});

test('worker guard allows configured TestFlight, and does not change other profiles', () => {
  assert.equal(runHook(worker).status, 0);
  for (const profile of ['development', 'preview', 'production', '']) {
    const result = runHook({ EAS_BUILD_PROFILE: profile });
    assert.equal(result.status, 0);
    assert.equal(result.stdout + result.stderr, '');
  }
});

test('production worker refuses unapproved coach note feature', () => {
  for (const value of ['true', 'TRUE', '1', '']) {
    const result = runHook({ EAS_BUILD_PROFILE: 'production', EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: value });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /COACH_NOTES off/);
  }
  assert.equal(runHook({ EAS_BUILD_PROFILE: 'production', EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES: 'false' }).status, 0);
});

test('store and TestFlight reject the unreleased request-draft feature', () => {
  for (const value of ['true', 'TRUE', '1', '']) {
    for (const profile of ['testflight','production']) {
      const result = runHook({...worker,EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT:value});
      assert.equal(result.status,1);
      assert.match(result.stderr,/NATIVE_REQUEST_DRAFT off/);
    }
  }
  assert.equal(runHook({...worker,EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT:'false'}).status,0);
});
test('store and TestFlight reject the unreleased coach request response feature', () => {
  for (const value of ['true', 'TRUE', '1', '']) {
    for (const profile of ['testflight','production']) {
      const result = runHook({...worker,EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE:value});
      assert.equal(result.status,1);
      assert.match(result.stderr,/NATIVE_COACH_REQUEST_RESPONSE off/);
    }
  }
  assert.equal(runHook({...worker,EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE:'false'}).status,0);
});
