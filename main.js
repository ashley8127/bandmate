'use strict';
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const Updater = require('./main/updater.js');

let win = null;
function create() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, title: 'BandMate',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.on('closed', () => { win = null; });
}

/* ---- Study data: lives in userData, NEVER touched by updates ---- */
const storeFile = () => path.join(app.getPath('userData'), 'bandmate-data.json');
ipcMain.handle('store:load', () => {
  try { return JSON.parse(fs.readFileSync(storeFile(), 'utf8')); } catch { return null; }
});
ipcMain.handle('store:save', (e, data) => {
  fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
  fs.writeFileSync(storeFile(), JSON.stringify(data));
  return true;
});
ipcMain.handle('file:saveText', async (e, { name, content }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, content);
  return r.filePath;
});

/* ---- In-app updater (0.1), adapted from Daily Knowledge/CozyInk ----
   main/updater.js checks GitHub Releases ashley8127/bandmate (public,
   tokenless), downloads + digest-verifies the arch-correct package,
   applies the per-file delta when published for the installed version
   (full-zip bundle swap fallback on Mac, silent NSIS installer on
   Windows), then relaunches. Quiet check ~4s after launch: failures
   stay silent, an available update only shows in the update UI. The
   asset always comes from a fresh check here in main, never from the
   renderer. userData (study data) is outside the bundle and is never
   touched by the updater except its own pending marker file. */
let lastUpdateCheck = null;
let updateCheckPromise = null;
let updateInstalling = false;

function publicUpdateCheck(check) {
  if (!check) return null;
  return {
    status: check.status, code: check.code || null,
    message: check.message || null,
    currentVersion: check.currentVersion,
    latestVersion: check.latestVersion || null,
    releaseName: check.releaseName || null,
    notes: check.notes || '', publishedAt: check.publishedAt || null,
    checkedAt: check.checkedAt || null,
    asset: check.asset ? { name: check.asset.name, size: check.asset.size } : null,
    delta: check.delta
      ? { size: check.delta.delta.size, manifestSize: check.delta.manifest.size } : null,
  };
}
function updaterState() {
  return {
    currentVersion: app.getVersion(), packaged: app.isPackaged,
    platform: process.platform, arch: process.arch,
    installing: updateInstalling,
    lastCheck: publicUpdateCheck(lastUpdateCheck),
  };
}
function broadcastUpdaterState() {
  if (win && !win.isDestroyed()) win.webContents.send('updater:state', updaterState());
}
function sendUpdateProgress(payload) {
  if (win && !win.isDestroyed()) win.webContents.send('updater:progress', payload);
}
let updateCheckQuiet = false;
function runUpdateCheck(quiet) {
  if (updateCheckPromise) {
    if (quiet || !updateCheckQuiet) return updateCheckPromise;
    return updateCheckPromise.catch(() => null).then(() => runUpdateCheck(false));
  }
  updateCheckQuiet = !!quiet;
  updateCheckPromise = (async () => {
    try {
      lastUpdateCheck = await Updater.checkForUpdates({
        currentVersion: app.getVersion(), arch: process.arch, platform: process.platform,
      });
    } catch (err) {
      if (quiet) return null;
      lastUpdateCheck = {
        status: 'error', code: err.code || 'error',
        message: err.message || String(err),
        currentVersion: app.getVersion(), checkedAt: new Date().toISOString(),
      };
    }
    broadcastUpdaterState();
    return publicUpdateCheck(lastUpdateCheck);
  })();
  const mine = updateCheckPromise;
  mine.finally(() => { if (updateCheckPromise === mine) updateCheckPromise = null; })
    .catch(() => {});
  return mine;
}
function scheduleQuietUpdateCheck() {
  if (!app.isPackaged) return;
  const timer = setTimeout(() => runUpdateCheck(true).catch(() => {}), 4000);
  if (timer.unref) timer.unref();
}
async function cleanupPendingUpdate() {
  try {
    const result = await Updater.cleanupPendingUpdate({
      dir: app.getPath('userData'), currentVersion: app.getVersion(),
      currentAppPath: Updater.currentAppBundlePath(app.getPath('exe')),
    });
    if (result.cleaned) console.log('Updater: cleaned up previous-version backup');
  } catch (err) { console.error('Updater backup cleanup failed:', err); }
}
async function installUpdate() {
  if (updateInstalling) {
    return { status: 'error', code: 'busy', message: 'An update is already being installed.' };
  }
  updateInstalling = true; broadcastUpdaterState();
  try { return await installUpdateInner(); }
  finally { updateInstalling = false; broadcastUpdaterState(); }
}
const errResult = (err) => ({
  status: 'error', code: err.code || 'install-failed',
  message: err.message || String(err),
});

async function installUpdateInner() {
  if (!app.isPackaged || (process.platform !== 'darwin' && process.platform !== 'win32')) {
    return { status: 'error', code: 'not-packaged',
      message: 'In-app updating works in the packaged BandMate app on macOS and Windows. ' +
        'This copy is running unpackaged, so download the new version from GitHub Releases instead.' };
  }
  const fresh = await runUpdateCheck(false);
  if (!fresh || fresh.status === 'error' || fresh.status === 'up-to-date') return fresh;

  if (process.platform === 'win32') {
    if (!lastUpdateCheck || !lastUpdateCheck.asset) {
      return { status: 'error', code: 'no-asset',
        message: 'BandMate ' + Updater.displayVersion(fresh.latestVersion) +
          ' is available, but that release has no downloadable Windows installer.',
        latestVersion: fresh.latestVersion };
    }
    try {
      const result = await Updater.performWindowsUpdate({
        check: lastUpdateCheck, tmpRoot: app.getPath('temp'), onProgress: sendUpdateProgress,
      });
      try { Updater.writePending(app.getPath('userData'), {
        newVersion: result.version, previousVersion: app.getVersion(),
        backupPath: null, deltaBackupDir: null, installedAt: new Date().toISOString(),
      }); } catch (e) { /* marker only */ }
      sendUpdateProgress({ stage: 'restarting', message: 'Update installed. Restarting BandMate…' });
      setTimeout(() => app.quit(), 900); // NSIS installer relaunches
      return { status: 'restarting', version: result.version };
    } catch (err) {
      sendUpdateProgress({ stage: 'error', message: err.message || String(err) });
      return errResult(err);
    }
  }

  const currentAppPath = Updater.currentAppBundlePath(app.getPath('exe'));
  if (!currentAppPath) {
    return { status: 'error', code: 'no-bundle',
      message: 'BandMate could not find its own app bundle, so it cannot update itself. ' +
        'Download the new version from GitHub Releases instead.' };
  }
  if (currentAppPath.includes('/AppTranslocation/')) {
    return { status: 'error', code: 'translocated',
      message: 'BandMate is running from a temporary translocated location. ' +
        'Move the app into your Applications folder, launch it from there, then update.' };
  }
  try {
    await fs.promises.access(path.dirname(currentAppPath), fs.constants.W_OK);
  } catch (e) {
    return { status: 'error', code: 'not-writable',
      message: 'BandMate cannot write to the folder it lives in (' +
        path.dirname(currentAppPath) + '), so it cannot replace itself. ' +
        'Move BandMate.app somewhere you own, like Applications, then try again.' };
  }
  if (!lastUpdateCheck || (!lastUpdateCheck.asset && !lastUpdateCheck.delta)) {
    return { status: 'error', code: 'no-asset',
      message: 'BandMate ' + Updater.displayVersion(fresh.latestVersion) +
        ' is available, but that release has no downloadable macOS package for this Mac, ' +
        'so it cannot be installed from inside the app.',
      latestVersion: fresh.latestVersion };
  }
  try {
    let result = null;
    if (lastUpdateCheck.delta) {
      try {
        result = await Updater.performDeltaUpdate({
          check: lastUpdateCheck, currentAppPath,
          userDataDir: app.getPath('userData'), tmpRoot: app.getPath('temp'),
          onProgress: sendUpdateProgress,
        });
      } catch (deltaErr) {
        console.error('Updater: delta failed, falling back to full zip:', deltaErr);
        sendUpdateProgress({ stage: 'installing',
          message: 'The delta update could not be applied, so BandMate is ' +
            'downloading the regular update package instead…' });
      }
    }
    if (!result) {
      result = await Updater.performUpdate({
        check: lastUpdateCheck, currentAppPath,
        userDataDir: app.getPath('userData'), tmpRoot: app.getPath('temp'),
        onProgress: sendUpdateProgress,
        copyImpl: (src, dest) => new Promise((resolve, reject) => {
          require('child_process').execFile('/usr/bin/ditto', [src, dest],
            (err) => (err ? reject(err) : resolve()));
        }),
      });
    }
    try { Updater.writePending(app.getPath('userData'), {
      newVersion: result.version, previousVersion: app.getVersion(),
      backupPath: result.backupPath || null, deltaBackupDir: result.backupDir || null,
      installedAt: new Date().toISOString(),
    }); } catch (e) { console.error('Updater: pending marker failed:', e); }
    sendUpdateProgress({ stage: 'restarting', message: 'Update installed. Restarting BandMate…' });
    setTimeout(() => { app.relaunch(); app.quit(); }, 900);
    return { status: 'restarting', version: result.version };
  } catch (err) {
    sendUpdateProgress({ stage: 'error', message: err.message || String(err) });
    return errResult(err);
  }
}

ipcMain.handle('updater:get-state', () => updaterState());
ipcMain.handle('updater:check', () => runUpdateCheck(false));
ipcMain.handle('updater:install', () => installUpdate());

app.whenReady().then(() => {
  create();
  cleanupPendingUpdate();
  scheduleQuietUpdateCheck();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) create(); });
