const fs = require('node:fs');
const path = require('node:path');

// Read-only check. It cannot confirm which Expo project owns the iOS signing
// credentials, or whether a particular build number is free.
function checkIosRelease(app, eas, verifiedProject) {
  const blockers = [];
  if (app.ios?.bundleIdentifier !== 'com.alexlennon.reppd-mobile') {
    blockers.push('Bundle ID does not match the existing Reppd iOS app.');
  }
  if (eas.submit?.production?.ios?.ascAppId !== '6823652914') {
    blockers.push('Submit profile does not target the existing Reppd App Store Connect record.');
  }
  const production = eas.build?.production;
  if (!production || production.developmentClient || production.ios?.developmentClient ||
      ![undefined, 'store'].includes(production.distribution) ||
      ![undefined, 'store'].includes(production.ios?.distribution) ||
      production.ios?.simulator) {
    blockers.push('Production build must be a device build for store distribution, not a dev client.');
  }
  if (eas.cli?.appVersionSource !== 'remote' ||
      (production?.ios?.autoIncrement ?? production?.autoIncrement) !== true) {
    blockers.push('Production iOS profile must increment the remote build number.');
  }
  const beta = eas.build?.testflight;
  if (beta?.environment !== 'preview' || beta.distribution !== 'store' || beta.extends ||
      beta.developmentClient || beta.ios?.developmentClient || beta.ios?.simulator ||
      beta.ios?.distribution || beta.ios?.environment || beta.ios?.buildConfiguration ||
      beta.env || beta.ios?.env) {
    blockers.push('TestFlight must use the preview environment and store device signing without build overrides.');
  }
  if (beta?.autoIncrement !== true || beta.ios?.autoIncrement !== undefined) {
    blockers.push('TestFlight must increment the remote iOS build number.');
  }
  const betaSubmit = eas.submit?.testflight;
  if (betaSubmit?.ios?.ascAppId !== '6823652914' || betaSubmit.extends ||
      betaSubmit.ios.groups !== undefined) {
    blockers.push('TestFlight upload must target the existing Reppd Apple record without assigning groups.');
  }
  if (!verifiedProject || !app.extra?.eas?.projectId ||
      app.extra.eas.projectId !== verifiedProject.projectId ||
      app.owner !== verifiedProject.owner || app.slug !== verifiedProject.slug) {
    blockers.push('Match the local EAS owner, slug and project ID to the independently verified iOS project.');
  }
  return blockers;
}

if (require.main === module) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'));
  const [owner, slug, projectId] = process.argv.slice(2);
  const blockers = checkIosRelease(read('app.json').expo, read('eas.json'),
    owner && slug && projectId ? { owner, slug, projectId } : undefined);
  if (blockers.length) {
    for (const blocker of blockers) console.error(`Not ready: ${blocker}`);
    process.exitCode = 1;
  } else {
    console.log('Local release config matches the supplied verified identity. Recheck signing and build history before starting a build.');
  }
}
module.exports = { checkIosRelease };
