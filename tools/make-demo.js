'use strict';
/* BandMate demo server — serve src/ statically so every screen can be
   eyeballed in a plain browser without Electron.
     node tools/make-demo.js [port]        (default 5179)
   Then open http://localhost:5179/        (the app, src/index.html)
             http://localhost:5179/__demo  (index of screens + data)
   Extra read-only endpoints for inspecting backend/content:
     /api/samples.json  built-in sample tests (with answers/evidence)
     /api/state.json    fresh store state seeded with the samples
   Note: window.bandmate (Electron preload) does not exist here, so
   persistence falls back to whatever the UI does without it. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');
const port = Number(process.argv[2] || process.env.PORT || 5179);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8',
};

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8' });
  res.end(body);
}
const sendJson = (res, obj) =>
  send(res, 200, JSON.stringify(obj, null, 2), MIME['.json']);

function demoIndex() {
  const files = fs.readdirSync(srcDir).sort();
  const screens = files.filter(f => f.endsWith('.html'));
  const items = screens.map(f =>
    `<li><a href="/${f}">${f}</a></li>`).join('');
  const all = files.map(f => `<li><a href="/${f}">${f}</a></li>`).join('');
  return `<!doctype html><title>BandMate demo</title>
<style>body{font-family:system-ui;margin:40px auto;max-width:640px;padding:0 20px;
background:#faf3e0;color:#173f42}a{color:#0d5c63}code{background:#fff;padding:2px 6px;border-radius:6px}</style>
<h1>BandMate demo</h1>
<p><img src="/icon.png" width="72" height="72" alt="BandMate icon"></p>
<h2>Screens (src/*.html)</h2><ul>${items || '<li>(none yet)</li>'}</ul>
<h2>Backend / content data</h2><ul>
<li><a href="/api/samples.json">/api/samples.json</a> — sample tests with answers + evidence</li>
<li><a href="/api/state.json">/api/state.json</a> — fresh store state seeded with samples</li></ul>
<h2>All files in src/</h2><ul>${all}</ul>
<p>Run the real app with <code>npm start</code> (Electron).</p>`;
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/__demo') return send(res, 200, demoIndex(), MIME['.html']);
  if (url === '/api/samples.json') {
    return sendJson(res, require(path.join(srcDir, 'sample-tests.js')).sampleTests);
  }
  if (url === '/api/state.json') {
    const store = require(path.join(srcDir, 'store.js'));
    const { sampleTests } = require(path.join(srcDir, 'sample-tests.js'));
    return sendJson(res, store.createInitialState(sampleTests));
  }
  if (url === '/icon.png') {
    const icon = path.join(root, 'assets', 'icon.png');
    if (fs.existsSync(icon)) return send(res, 200, fs.readFileSync(icon), MIME['.png']);
    return send(res, 404, 'no icon yet — run python3 tools/make-icon.py');
  }
  const rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  const file = path.normalize(path.join(srcDir, rel));
  if (!file.startsWith(srcDir + path.sep) && file !== srcDir) {
    return send(res, 403, 'forbidden');
  }
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'not found: ' + rel + '  (see /__demo)');
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
  });
});

server.listen(port, () => {
  console.log('BandMate demo: http://localhost:' + port + '/  (index: /__demo)');
});
