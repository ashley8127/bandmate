#!/usr/bin/env node
/* BandMate release builder (adapted from Daily Knowledge/CozyInk).
 *
 * Usage:
 *   node tools/build-release.js [--skip-build] [--publish]
 *     [--prev-version 0.1.0]
 *     [--prev-arm64 <BandMate.app>]
 *     [--prev-x64   <BandMate.app>]
 *
 * Produces in dist/:
 *   BandMate-<v>-arm64-mac.zip   Mac Apple Silicon
 *   BandMate-<v>-mac.zip         Mac Intel
 *   BandMate-<v>-win.zip         Windows portable zip
 *   BandMate-<v>-win-x64.exe     Windows NSIS installer (the in-app
 *                                updater uses this; zip is manual)
 *   BandMate-<v>-<arch>-manifest.json
 *   BandMate-<v>-delta-from-<prev>-<arch>.zip  (arch arm64|x64,
 *                                only when a prev bundle is given)
 *
 * asar is disabled (package.json build.asar) so delta updates can
 * replace individual files; manifest/diff logic is shared with the
 * updater (main/updater.js). First release (0.1.0) has no previous
 * version: run without --prev-version and only full assets +
 * manifests are produced (in-app update then uses the full zip /
 * NSIS installer). From the next release on, snapshot the previous
 * version's dist/mac-arm64 + dist/mac apps to
 * ../bandmate-prev/{arm64,x64}/BandMate.app BEFORE building and pass
 * --prev-version <old>; a missing prev bundle then is a hard error,
 * never a silently delta-less release.
 *
 * --publish uploads the assets to GitHub Releases ashley8127/bandmate
 * as tag v<version> via gh (creates the release, or clobber-uploads
 * if it already exists). Without it, the exact gh command is printed.
 * Requires assets/icon.png (electron-builder + NSIS icon). */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Updater = require('../main/updater.js');

const repo = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
const version = pkg.version;
const dist = path.join(repo, 'dist');
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const skipBuild = args.includes('--skip-build');
const publish = args.includes('--publish');
const prevVersion = argValue('--prev-version') || null;
const prevBundles = {
  arm64: argValue('--prev-arm64') ||
    path.join(repo, '..', 'bandmate-prev', 'arm64', 'BandMate.app'),
  x64: argValue('--prev-x64') ||
    path.join(repo, '..', 'bandmate-prev', 'x64', 'BandMate.app'),
};
const builtApps = {
  arm64: path.join(dist, 'mac-arm64', 'BandMate.app'),
  x64: path.join(dist, 'mac', 'BandMate.app'),
};

function run(cmd, cmdArgs, opts) {
  console.log('+', cmd, cmdArgs.join(' '));
  execFileSync(cmd, cmdArgs, { cwd: repo, stdio: 'inherit', ...opts });
}
const mb = (bytes) => (bytes / (1024 * 1024)).toFixed(1) + ' MB';
const sizeOf = (file) => fs.statSync(file).size;

// PNG-in-ICO wrapper so makensis can use assets/icon.png as the
// installer icon without extra tooling.
function writeIcoFromPng(pngPath, icoPath) {
  const png = fs.readFileSync(pngPath);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = 0; entry[1] = 0; // 256x256 (0 means 256 in ICO)
  entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8); entry.writeUInt32LE(22, 12);
  fs.writeFileSync(icoPath, Buffer.concat([header, entry, png]));
}

function buildBundles() {
  if (skipBuild) return;
  if (!fs.existsSync(path.join(repo, 'assets', 'icon.png'))) {
    throw new Error('assets/icon.png is missing: electron-builder and ' +
      'the NSIS installer need it. Add the app icon, then re-run.');
  }
  run('npx', ['electron-builder', '--mac', 'zip', '--arm64', '--x64', '--publish=never']);
  run('npx', ['electron-builder', '--win', 'zip', '--x64', '--publish=never']);
  // Windows installer: electron-builder's NSIS target needs Wine
  // on Linux, so build it with makensis from win-unpacked.
  writeIcoFromPng(path.join(repo, 'assets', 'icon.png'), path.join(dist, 'icon.ico'));
  fs.mkdirSync(path.join(dist, '.nsis-tmp'), { recursive: true });
  run('makensis', ['-DVERSION=' + version,
    '-DAPPDIR=' + path.join(dist, 'win-unpacked'),
    '-DOUTFILE=' + path.join(dist, 'BandMate-' + version + '-win-x64.exe'),
    path.join(repo, 'tools', 'bandmate-installer.nsi')],
    { env: { ...process.env, TMPDIR: path.join(dist, '.nsis-tmp') } });
}

async function buildManifest(arch, fullApp) {
  const files = await Updater.hashBundleFiles(fullApp);
  const entries = [...files.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([p, f]) => f.type === 'symlink'
      ? { path: p, type: 'symlink', target: f.target }
      : { path: p, type: 'file', size: f.size, sha256: f.sha256, mode: f.mode });
  const manifest = {
    format: Updater.MANIFEST_FORMAT, version, arch,
    generatedAt: new Date().toISOString(), files: entries,
  };
  const out = path.join(dist, `BandMate-${version}-${arch}-manifest.json`);
  fs.writeFileSync(out, JSON.stringify(manifest, null, 1) + '\n');
  return { manifest, out };
}

// Very old previous bundles (0.2.0) keep app code inside app.asar. Expand
// its entries to the plain-file layout (Contents/Resources/app/…)
// using the hashes in the asar header, so the delta diff compares
// file contents, not container formats. (Same approach as
// CozyInk's build-release.)
function expandAsarEntries(asarPath, into) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    const headerPickleSize = head.readUInt32LE(4);
    const headerBuf = Buffer.alloc(headerPickleSize);
    fs.readSync(fd, headerBuf, 0, headerPickleSize, 8);
    const jsonLen = headerBuf.readUInt32LE(4);
    const header = JSON.parse(headerBuf.subarray(8, 8 + jsonLen).toString('utf8'));
    (function walk(node, prefix) {
      for (const [name, entry] of Object.entries(node.files || {})) {
        const rel = prefix ? prefix + '/' + name : name;
        if (entry.files) { walk(entry, rel); continue; }
        if (entry.unpacked) continue;
        into.set('Contents/Resources/app/' + rel, {
          type: 'file', size: entry.size,
          sha256: entry.integrity && entry.integrity.hash,
          mode: entry.executable ? 0o755 : 0o644,
        });
      }
    })(header, '');
  } finally { fs.closeSync(fd); }
}

async function hashPreviousBundle(bundlePath) {
  const files = await Updater.hashBundleFiles(bundlePath);
  const asar = path.join(bundlePath, 'Contents', 'Resources', 'app.asar');
  if (fs.existsSync(asar) &&
      !fs.existsSync(path.join(bundlePath, 'Contents', 'Resources', 'app'))) {
    for (const p of [...files.keys()]) {
      if (p === 'Contents/Resources/app.asar' ||
          p.startsWith('Contents/Resources/app.asar.unpacked/')) files.delete(p);
    }
    expandAsarEntries(asar, files);
  }
  return files;
}

async function buildDelta(arch, fullApp, manifest) {
  if (!prevVersion) {
    console.log(`delta ${arch}: skipped (no --prev-version; ` +
      'first release or full-asset update only)');
    return null;
  }
  const prevBundle = path.resolve(prevBundles[arch]);
  if (!fs.existsSync(prevBundle)) {
    throw new Error(`no prev ${arch} bundle at ${prevBundle}: ` +
      `delta-from-${prevVersion} cannot be generated. Snapshot the ` +
      `${prevVersion} app there before building (see header), or pass ` +
      `--prev-arm64/--prev-x64.`);
  }
  const prevFiles = await hashPreviousBundle(prevBundle);
  const diff = Updater.diffManifest(prevFiles,
    Updater.parseManifest(JSON.stringify(manifest), version));
  console.log(`delta ${arch} from ${prevVersion}: ${diff.changed.length} changed/added ` +
    `(${mb(diff.changedBytes)} uncompressed), ${diff.deleted.length} deleted, ` +
    `${diff.unchanged} unchanged`);
  for (const f of diff.changed) console.log('  changed:', f.path);
  const out = path.join(dist,
    `BandMate-${version}-delta-from-${prevVersion}-${arch}.zip`);
  fs.rmSync(out, { force: true });
  const filePaths = diff.changed.filter((f) => f.type === 'file').map((f) => f.path);
  if (filePaths.length) {
    run('zip', ['-9', '-q', '-X', '--symlinks', out, ...filePaths], { cwd: fullApp });
  } else {
    run('zip', ['-q', '-X', out, '-j', '/dev/null']);
  }
  return { out, diff };
}

async function main() {
  fs.mkdirSync(dist, { recursive: true });
  buildBundles();
  const assets = [
    path.join(dist, `BandMate-${version}-arm64-mac.zip`),
    path.join(dist, `BandMate-${version}-mac.zip`),
    path.join(dist, `BandMate-${version}-win.zip`),
    path.join(dist, `BandMate-${version}-win-x64.exe`),
  ];
  for (const arch of ['arm64', 'x64']) {
    const { manifest, out } = await buildManifest(arch, builtApps[arch]);
    assets.push(out);
    const delta = await buildDelta(arch, builtApps[arch], manifest);
    if (delta) assets.push(delta.out);
  }
  // electron-builder side files are not release assets.
  for (const f of fs.readdirSync(dist)) {
    if (/\.blockmap$/.test(f) || /^latest.*\.yml$/.test(f) ||
        f === 'builder-debug.yml' || f === 'icon.ico') {
      fs.rmSync(path.join(dist, f), { force: true });
    }
  }
  console.log('\nrelease assets for v' + version + ':');
  const missing = [];
  for (const f of assets) {
    if (fs.existsSync(f)) console.log('  ' + path.basename(f) + '  ' + sizeOf(f) + ' bytes (' + mb(sizeOf(f)) + ')');
    else { console.log('  MISSING: ' + path.basename(f)); missing.push(path.basename(f)); }
  }
  if (missing.length) {
    throw new Error('release build incomplete, missing assets: ' + missing.join(', '));
  }
  const tag = 'v' + version;
  const names = assets.map((f) => path.basename(f));
  if (publish) {
    let exists = true;
    try {
      execFileSync('gh', ['release', 'view', tag, '--repo', 'ashley8127/bandmate'],
        { cwd: dist, stdio: 'pipe' });
    } catch (e) { exists = false; }
    if (exists) {
      run('gh', ['release', 'upload', tag, ...names, '--clobber',
        '--repo', 'ashley8127/bandmate'], { cwd: dist });
    } else {
      run('gh', ['release', 'create', tag, ...names,
        '--repo', 'ashley8127/bandmate', '--title', 'BandMate ' + version,
        '--notes', 'BandMate ' + version], { cwd: dist });
    }
    console.log('published https://github.com/ashley8127/bandmate/releases/tag/' + tag);
  } else {
    console.log('\nto publish:');
    console.log('  cd dist && gh release create ' + tag + ' ' + names.join(' ') +
      ' --repo ashley8127/bandmate --title "BandMate ' + version + '"');
    console.log('  (or re-run with --publish; existing release => upload --clobber)');
  }
  console.log('\nbefore the NEXT release, snapshot this version for deltas:');
  console.log('  mkdir -p ../bandmate-prev/arm64 ../bandmate-prev/x64');
  console.log('  cp -R dist/mac-arm64/BandMate.app ../bandmate-prev/arm64/');
  console.log('  cp -R dist/mac/BandMate.app ../bandmate-prev/x64/');
}

main().catch((err) => { console.error(err); process.exit(1); });
