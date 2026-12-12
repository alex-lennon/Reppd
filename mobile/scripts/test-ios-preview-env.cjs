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
};

test('allows explicit verified sandbox settings, with the unreleased feature off', () => {
  assert.deepEqual(check(sample, verified), []);
  assert.deepEqual(check({ ...sample, EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS: undefined }, verified), []);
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
  ], { encoding: 'utf8', env: { ...sample, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: badValue, EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS: 'true' } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /publishable key/);
  assert.match(result.stderr, /TRAINING_REQUESTS off/);
  assert.doesNotMatch(result.stderr + result.stdout, /fixture_never_print/);
});
