/* BandMate update UI (Settings) — English, self-contained, no deps.
 *
 * Usage (frontend): add a container in Settings and load this script:
 *   <div id="update-settings"></div>
 *   <script src="update-ui.js"></script>
 * It auto-mounts into #update-settings (or [data-update-settings]) on
 * DOMContentLoaded. Or mount manually: BandMateUpdateUI.mount(el).
 * Talks only to window.bandmate.updater (preload bridge); if the bridge
 * is missing (plain browser preview) it renders a disabled note.
 * A quiet launch check in main broadcasts state here, so an available
 * update shows up without the user pressing anything. */
(function () {
  'use strict';

  var CSS = [
    '.bm-update{font:inherit;color:inherit}',
    '.bm-update h3{margin:0 0 4px;font-size:15px}',
    '.bm-update .bm-up-sub{opacity:.75;font-size:13px;margin:0 0 10px}',
    '.bm-update .bm-up-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.bm-update button{font:inherit;padding:7px 14px;border-radius:8px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit;cursor:pointer}',
    '.bm-update button:disabled{opacity:.5;cursor:default}',
    '.bm-update button.bm-up-primary{background:#2563eb;border-color:#2563eb;color:#fff}',
    '.bm-update .bm-up-status{font-size:13px;margin:10px 0 0;white-space:pre-wrap}',
    '.bm-update .bm-up-notes{font-size:13px;opacity:.85;white-space:pre-wrap;margin:8px 0 0;max-height:160px;overflow:auto}',
    '.bm-update .bm-up-bar{height:6px;border-radius:3px;background:rgba(127,127,127,.25);overflow:hidden;margin-top:10px;display:none}',
    '.bm-update .bm-up-bar i{display:block;height:100%;width:0;background:#2563eb;transition:width .2s}',
    '.bm-update .bm-up-badge{display:inline-block;padding:1px 8px;border-radius:999px;background:#2563eb;color:#fff;font-size:11px;vertical-align:2px;margin-left:6px}',
  ].join('\n');

  function fmtSize(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function displayVersion(v) {
    return typeof v === 'string' ? v.replace(/^(\d+\.\d+)\.\d+.*$/, '$1') : v;
  }

  function mount(el) {
    if (!el || el.dataset.bmUpdateMounted) return null;
    el.dataset.bmUpdateMounted = '1';
    var api = (typeof window !== 'undefined' && window.bandmate && window.bandmate.updater) || null;

    el.innerHTML =
      '<div class="bm-update">' +
      '<style>' + CSS + '</style>' +
      '<h3>Software update<span class="bm-up-badge" hidden>Update available</span></h3>' +
      '<p class="bm-up-sub">BandMate <span class="bm-up-current">…</span>. ' +
      'Your study data is kept when updating.</p>' +
      '<div class="bm-up-row">' +
      '<button type="button" class="bm-up-check">Check for updates</button>' +
      '<button type="button" class="bm-up-install bm-up-primary" hidden>Download &amp; install</button>' +
      '</div>' +
      '<p class="bm-up-status" role="status"></p>' +
      '<div class="bm-up-bar"><i></i></div>' +
      '<p class="bm-up-notes"></p>' +
      '</div>';

    var badge = el.querySelector('.bm-up-badge');
    var current = el.querySelector('.bm-up-current');
    var checkBtn = el.querySelector('.bm-up-check');
    var installBtn = el.querySelector('.bm-up-install');
    var status = el.querySelector('.bm-up-status');
    var notes = el.querySelector('.bm-up-notes');
    var bar = el.querySelector('.bm-up-bar');
    var barFill = bar.querySelector('i');
    var busy = false;

    function setBusy(v) {
      busy = v;
      checkBtn.disabled = v || !api;
      installBtn.disabled = v || !api;
    }
    function render(state) {
      if (!state) return;
      current.textContent = displayVersion(state.currentVersion || '');
      var check = state.lastCheck;
      var available = !!(check && check.status === 'update-available');
      badge.hidden = !available;
      installBtn.hidden = !available;
      if (available) {
        var size = check.delta ? check.delta.size + check.delta.manifestSize
          : (check.asset ? check.asset.size : null);
        installBtn.textContent = 'Download & install ' +
          displayVersion(check.latestVersion) + (size ? ' (' + fmtSize(size) + ')' : '');
        status.textContent = 'BandMate ' + displayVersion(check.latestVersion) +
          ' is available. The app will restart to finish updating.';
        notes.textContent = check.notes || '';
      } else if (check && check.status === 'up-to-date') {
        status.textContent = 'You are on the latest version.';
        notes.textContent = '';
      } else if (check && check.status === 'error') {
        status.textContent = check.message || 'Could not check for updates.';
        notes.textContent = '';
      }
      setBusy(!!state.installing);
    }
    function onProgress(p) {
      if (!p) return;
      if (p.message) status.textContent = p.message;
      if (typeof p.percent === 'number') {
        bar.style.display = 'block';
        barFill.style.width = Math.max(0, Math.min(100, p.percent)) + '%';
      }
      if (p.stage === 'error' || p.stage === 'restarting') {
        bar.style.display = 'none';
        setBusy(p.stage === 'restarting');
      }
    }

    if (!api) {
      status.textContent = 'Updates are available in the installed BandMate app.';
      setBusy(false);
      checkBtn.disabled = true;
      return { render: render };
    }

    checkBtn.addEventListener('click', function () {
      if (busy) return;
      setBusy(true);
      status.textContent = 'Checking for updates…';
      api.check().then(function () { return api.getState(); })
        .then(render)
        .catch(function (err) { status.textContent = String((err && err.message) || err); })
        .then(function () { setBusy(false); });
    });
    installBtn.addEventListener('click', function () {
      if (busy) return;
      setBusy(true);
      status.textContent = 'Downloading update…';
      api.install().then(function (result) {
        if (result && result.status === 'error') {
          status.textContent = result.message || 'The update could not be installed.';
          bar.style.display = 'none';
          setBusy(false);
        } else if (result && result.status === 'up-to-date') {
          status.textContent = 'You are on the latest version.';
          setBusy(false);
        }
        // 'restarting': main relaunches the app; nothing more to do.
      }).catch(function (err) {
        status.textContent = String((err && err.message) || err);
        setBusy(false);
      });
    });

    if (api.onState) api.onState(render);
    if (api.onProgress) api.onProgress(onProgress);
    api.getState().then(render).catch(function () {});
    return { render: render };
  }

  function autoMount() {
    var el = document.querySelector('#update-settings, [data-update-settings]');
    if (el) mount(el);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoMount);
    } else {
      autoMount();
    }
  }
  var exported = { mount: mount, autoMount: autoMount, fmtSize: fmtSize };
  if (typeof window !== 'undefined') window.BandMateUpdateUI = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})();
