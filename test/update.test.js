'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const U = require('../main/updater.js');

const asset = (name, size = 1000) => ({
  id: 1, name, size,
  url: 'https://api.github.com/repos/ashley8127/bandmate/releases/assets/1',
  browser_download_url:
    'https://github.com/ashley8127/bandmate/releases/download/v0.2.0/' + name,
  digest: 'sha256:' + 'a'.repeat(64),
});
const release = (tag, assets) => ({
  tag_name: tag, name: 'BandMate ' + tag, body: '## Notes\n**New** things',
  published_at: '2027-01-02T00:00:00Z', assets,
});
const fullAssets = () => [
  asset('BandMate-0.2.0-arm64-mac.zip', 5000),
  asset('BandMate-0.2.0-mac.zip', 5100),
  asset('BandMate-0.2.0-win.zip', 5200),
  asset('BandMate-0.2.0-win-x64.exe', 5300),
  asset('BandMate-0.2.0-arm64-manifest.json', 100),
  asset('BandMate-0.2.0-delta-from-0.1.0-arm64.zip', 300),
  asset('BandMate-0.2.0-x64-manifest.json', 100),
  asset('BandMate-0.2.0-delta-from-0.1.0-x64.zip', 320),
];

test('version parsing and comparison', () => {
  assert.equal(U.parseVersion('v0.1.0').normalized, '0.1.0');
  assert.equal(U.parseVersion('0.1'), null);
  assert.equal(U.parseVersion('latest'), null);
  assert.equal(U.compareVersions('0.2.0', '0.1.9'), 1);
  assert.equal(U.compareVersions('0.1.0', '0.1.0'), 0);
  assert.equal(U.compareVersions('0.1.0', '0.2.0'), -1);
  assert.equal(U.compareVersions('1.0.0-beta.1', '1.0.0'), -1);
  assert.equal(U.compareVersions('garbage', '0.1.0'), null);
  assert.equal(U.isNewerVersion('0.1.1', '0.1.0'), true);
  assert.equal(U.isNewerVersion('0.1.0', '0.1.0'), false);
  assert.equal(U.displayVersion('0.2.1'), '0.2');
});

test('update source is pinned to ashley8127/bandmate releases', () => {
  assert.equal(U.REPO, 'ashley8127/bandmate');
  assert.equal(U.EXPECTED_BUNDLE_ID, 'com.ashley8127.bandmate');
  assert.ok(U.isPinnedAssetUrl(
    'https://api.github.com/repos/ashley8127/bandmate/releases/assets/42'));
  assert.ok(U.isPinnedAssetUrl(
    'https://github.com/ashley8127/bandmate/releases/download/v0.2.0/BandMate-0.2.0-mac.zip'));
  assert.ok(!U.isPinnedAssetUrl(
    'https://github.com/ashley8127/tu-kien-thuc-moi-ngay/releases/download/v1/x.zip'));
  assert.ok(!U.isPinnedAssetUrl('http://github.com/ashley8127/bandmate/releases/download/v1/x.zip'));
  assert.ok(!U.isPinnedAssetUrl('https://evil.example.com/bandmate.zip'));
});

test('interpretRelease: up-to-date, and per-platform asset + delta pick', () => {
  const same = U.interpretRelease(release('v0.1.0', fullAssets()), '0.1.0', 'arm64', 'darwin');
  assert.equal(same.status, 'up-to-date');
  assert.equal(same.asset, null);

  const arm = U.interpretRelease(release('v0.2.0', fullAssets()), '0.1.0', 'arm64', 'darwin');
  assert.equal(arm.status, 'update-available');
  assert.equal(arm.asset.name, 'BandMate-0.2.0-arm64-mac.zip');
  assert.equal(arm.delta.delta.name, 'BandMate-0.2.0-delta-from-0.1.0-arm64.zip');
  assert.equal(arm.delta.manifest.name, 'BandMate-0.2.0-arm64-manifest.json');
  assert.match(arm.notes, /New things/);

  const intel = U.interpretRelease(release('v0.2.0', fullAssets()), '0.1.0', 'x64', 'darwin');
  assert.equal(intel.asset.name, 'BandMate-0.2.0-mac.zip');
  assert.equal(intel.delta.delta.name, 'BandMate-0.2.0-delta-from-0.1.0-x64.zip');

  const win = U.interpretRelease(release('v0.2.0', fullAssets()), '0.1.0', 'x64', 'win32');
  assert.equal(win.asset.name, 'BandMate-0.2.0-win-x64.exe');
  assert.equal(win.delta, null); // Windows updates via the NSIS installer

  // Delta only matches the exact installed version; otherwise full zip.
  const skipped = U.interpretRelease(release('v0.2.0', fullAssets()), '0.0.9', 'arm64', 'darwin');
  assert.equal(skipped.delta, null);
  assert.equal(skipped.asset.name, 'BandMate-0.2.0-arm64-mac.zip');

  assert.throws(() => U.interpretRelease(release('nightly', []), '0.1.0', 'arm64', 'darwin'),
    /not a version/);
});

test('checkForUpdates hits the pinned GitHub API (fake fetch)', async () => {
  let seenUrl = null;
  const fetchImpl = async (url) => {
    seenUrl = url;
    return {
      ok: true, status: 200, headers: new Map(),
      json: async () => release('v0.2.0', fullAssets()),
    };
  };
  const check = await U.checkForUpdates({
    currentVersion: '0.1.0', arch: 'arm64', platform: 'darwin', fetchImpl,
  });
  assert.equal(seenUrl, 'https://api.github.com/repos/ashley8127/bandmate/releases/latest');
  assert.equal(check.status, 'update-available');
  assert.equal(check.latestVersion, '0.2.0');
});

test('manifest parse + diff drives the delta file list', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bandmate-bundle-'));
  try {
    fs.mkdirSync(path.join(dir, 'Contents/Resources/app/src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Contents/Resources/app/main.js'), 'v2');
    fs.writeFileSync(path.join(dir, 'Contents/Resources/app/src/index.html'), 'same');
    const files = await U.hashBundleFiles(dir);
    const entries = [...files.entries()].map(([p, f]) => ({
      path: p, type: 'file', size: f.size, sha256: f.sha256, mode: f.mode,
    }));
    const manifest = U.parseManifest(JSON.stringify({
      format: U.MANIFEST_FORMAT, version: '0.2.0', arch: 'arm64', files: entries,
    }), '0.2.0');
    assert.equal(manifest.files.length, 2);

    // Previous install: main.js older, index.html identical, one deleted file.
    const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
    const prev = new Map([
      ['Contents/Resources/app/main.js',
        { type: 'file', size: 2, sha256: sha('v1'), mode: 0o644 }],
      ['Contents/Resources/app/src/index.html',
        { type: 'file', size: 4, sha256: sha('same'), mode: 0o644 }],
      ['Contents/Resources/app/old.js',
        { type: 'file', size: 3, sha256: sha('old'), mode: 0o644 }],
    ]);
    const diff = U.diffManifest(prev, manifest);
    assert.deepEqual(diff.changed.map((f) => f.path),
      ['Contents/Resources/app/main.js']);
    assert.deepEqual(diff.deleted, ['Contents/Resources/app/old.js']);
    assert.equal(diff.unchanged, 1);

    // Unsafe / mismatched manifests are rejected, never applied.
    assert.throws(() => U.parseManifest(JSON.stringify({
      format: U.MANIFEST_FORMAT, version: '0.3.0', files: entries,
    }), '0.2.0'), /manifest/i);
    assert.equal(U.isSafeBundlePath('../escape'), false);
    assert.equal(U.isSafeBundlePath('Contents/Resources/app/main.js'), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pending marker round-trips in userData without touching study data', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bandmate-userdata-'));
  try {
    const study = path.join(dir, 'bandmate-data.json');
    fs.writeFileSync(study, '{"attempts":[1,2,3]}');
    U.writePending(dir, { newVersion: '0.2.0', previousVersion: '0.1.0' });
    assert.equal(U.readPending(dir).newVersion, '0.2.0');
    assert.equal(fs.readFileSync(study, 'utf8'), '{"attempts":[1,2,3]}');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
