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
