const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkIosRelease } = require('./check-ios-release.cjs');
const app = require('../app.json').expo;
const eas = require('../eas.json');
const verified = { owner: 'fixture-owner', slug: 'fixture-ios', projectId: 'fixture-only' };
const linked = { ...app, ...verified, extra: { eas: { projectId: verified.projectId } } };

test('unverified, missing or mismatched project prevents release', () => {
  assert.match(checkIosRelease(app, eas).join(' '), /independently verified/);
  assert.match(checkIosRelease(linked, eas).join(' '), /independently verified/);
  assert.match(checkIosRelease(linked, eas, { ...verified, slug: 'wrong' }).join(' '), /independently verified/);
});

test('matching fixture passes the local configuration check', () => {
  assert.deepEqual(checkIosRelease(linked, eas, verified), []);
});

test('wrong Apple identity, dev build and broken remote versioning block release', () => {
  const bad = structuredClone(eas);
  bad.submit.production.ios.ascAppId = '123';
  bad.build.production.ios = { simulator: true, distribution: 'internal', autoIncrement: false };
  const blockers = checkIosRelease({ ...linked, ios: {} }, bad, verified);
  assert.equal(blockers.length, 4);
  assert.match(blockers.join(' '), /Bundle ID.*Submit profile.*device build.*remote build number/);
});

test('TestFlight cannot silently target live settings or install-only signing', () => {
  for (const change of [
    { environment: 'production' },
    { distribution: 'internal' },
    { extends: 'production' },
    { developmentClient: true },
    { ios: { simulator: true } },
    { ios: { buildConfiguration: 'Debug' } },
    { ios: { environment: 'production' } },
    { env: { EXPO_PUBLIC_REPPD_SITE_URL: 'https://www.reppd.xyz' } },
  ]) {
    const bad = structuredClone(eas);
    Object.assign(bad.build.testflight, change);
    assert.match(checkIosRelease(linked, bad, verified).join(' '), /preview environment and store device signing/);
  }
});

test('TestFlight uses the same Apple record, remote build number and no tester group overrides', () => {
  const bad = structuredClone(eas);
  bad.build.testflight.ios = { autoIncrement: false };
  bad.submit.testflight.ios.ascAppId = '123';
  assert.match(checkIosRelease(linked, bad, verified).join(' '), /increment the remote iOS build number.*existing Reppd Apple record/);
  bad.submit.testflight.ios.ascAppId = '6823652914';
  bad.submit.testflight.ios.groups = ['Some group'];
  assert.match(checkIosRelease(linked, bad, verified).join(' '), /without assigning groups/);
});
