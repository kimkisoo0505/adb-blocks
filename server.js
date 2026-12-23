// ADB 블록 자동화 - 로컬 서버
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFile } = require('child_process');
const adb = require('./lib/adb');
const engine = require('./lib/engine');
const crawl = require('./lib/chrome');
const mirror = require('./lib/mirror');
const ocr = require('./lib/ocr');

const PORT = Number(process.env.PORT) || 8787;
adb.config.port = PORT;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const BLOCKLY = path.join(ROOT, 'node_modules', 'blockly');
const PROJECTS = path.join(adb.DATA, 'projects');
fs.mkdirSync(PROJECTS, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.cur': 'image/x-icon', '.ico': 'image/x-icon', '.csv': 'text/csv; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

// ---------- SSE ----------
const clients = new Set();
const logHistory = [];
engine.bus.on('event', ev => {
  if (ev.type === 'log') { logHistory.push(ev); if (logHistory.length > 300) logHistory.shift(); }
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of clients) res.write(data);
});

function send(res, code, body, type) {
  if (Buffer.isBuffer(body)) { res.writeHead(code, { 'Content-Type': type || 'application/octet-stream', 'Cache-Control': 'no-store' }); return res.end(body); }
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 20e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
  });
}
function serveFile(res, base, rel) {
  const p = path.normalize(path.join(base, rel));
  if (!p.startsWith(base)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(p, (err, data) => {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    res.end(data);
  });
}
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 휴대폰에 띄우는 팝업 페이지
function popupPage(title, msg) {
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(title || '알림')}</title>
<style>html,body{margin:0;height:100%;font-family:sans-serif;background:rgba(20,24,32,.92)}
.wrap{display:flex;align-items:center;justify-content:center;height:100%;padding:24px;box-sizing:border-box}
.card{background:#fff;border-radius:22px;padding:28px 24px;width:100%;max-width:520px;box-shadow:0 20px 60px rgba(0,0,0,.4);text-align:center;animation:pop .25s ease-out}
@keyframes pop{from{transform:scale(.85);opacity:0}}
h1{margin:0 0 14px;font-size:24px;color:#1e2430}p{margin:0 0 24px;font-size:20px;color:#333;white-space:pre-wrap;word-break:break-word}
button{width:100%;padding:14px;font-size:18px;border:0;border-radius:12px;background:#1f6feb;color:#fff}</style></head>
<body><div class="wrap"><div class="card">${title ? `<h1>${escHtml(title)}</h1>` : ''}<p>${escHtml(msg)}</p>
<button onclick="window.close();history.length>1?history.back():document.body.innerHTML='<p style=&quot;color:#fff;text-align:center;margin-top:40vh&quot;>뒤로 버튼을 눌러 닫으세요</p>'">확인</button></div></div>
<script>navigator.vibrate&&navigator.vibrate(200)</script></body></html>`;
}
const safeName = s => String(s).replace(/[\\/:*?"<>|]/g, '_').slice(0, 80);

// ---------- ADB 자동 설치 (Google 공식 platform-tools) ----------
function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { file.close(); return download(r.headers.location, dest).then(resolve, reject); }
      if (r.statusCode !== 200) return reject(new Error('HTTP ' + r.statusCode));
      r.pipe(file); file.on('finish', () => file.close(resolve));
    }).on('error', reject);
  });
}
async function setupAdb() {
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'darwin' : 'linux';
  const toolsDir = path.join(adb.DATA, 'tools');
  fs.mkdirSync(toolsDir, { recursive: true });
  const zip = path.join(toolsDir, 'platform-tools.zip');
  engine.log('info', 'platform-tools 다운로드 중...');
  await download(`https://dl.google.com/android/repository/platform-tools-latest-${os}.zip`, zip);
  engine.log('info', '압축 해제 중...');
  await new Promise((resolve, reject) => {
    const cb = err => err ? reject(err) : resolve();
    if (process.platform === 'win32') execFile('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${toolsDir}' -Force`], cb);
    else execFile('unzip', ['-o', zip, '-d', toolsDir], cb);
  });
  fs.unlinkSync(zip);
  adb.config.adbPath = path.join(toolsDir, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
  adb.saveConfig(); adb.resetAdbPath();
  engine.log('info', 'ADB 설치 완료: ' + adb.config.adbPath);
  return adb.config.adbPath;
}

// ---------- 라우팅 ----------
async function handle(req, res) {
  const remoteReq = !!req.socket.adbRemote; // 다른 PC 에서 들어온 요청
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const q = Object.fromEntries(url.searchParams);
  try {
    if (p === '/' || p === '/index.html') return serveFile(res, PUBLIC, 'index.html');
    if (p.startsWith('/blockly/')) return serveFile(res, BLOCKLY, p.slice(9));
    if (p === '/popup') return send(res, 200, Buffer.from(popupPage(q.t || '', q.m || '')), 'text/html; charset=utf-8');
    if (!p.startsWith('/api/')) return serveFile(res, PUBLIC, p.slice(1));

    const dev = new adb.Device(q.serial || '');

    // 다른 PC 에서는 이 PC 의 실행 파일 경로 같은 설정을 바꿀 수 없음
    if (remoteReq && ((p === '/api/config' && req.method === 'POST') || p === '/api/setup-adb')) return send(res, 403, { error: '이 설정은 프로그램이 설치된 PC 에서만 바꿀 수 있습니다' });
    if (p === '/api/remote') {
      if (req.method === 'POST') {
        if (remoteReq) return send(res, 403, { error: '원격 접속 설정은 이 PC 에서만 바꿀 수 있습니다' });
        const b = await readBody(req);
        const cur = remoteCfg();
        adb.config.remote = {
          enabled: !!b.enabled, port: Number(b.port) || cur.port, user: String(b.user || cur.user).trim() || 'admin',
          password: b.password !== undefined ? String(b.password) : cur.password,
        };
        if (adb.config.remote.enabled && !adb.config.remote.password) adb.config.remote.password = crypto.randomBytes(6).toString('base64url');
        adb.saveConfig();
        try { if (adb.config.remote.enabled) await startRemote(); else stopRemote(); }
        catch (e) { adb.config.remote.enabled = false; adb.saveConfig(); return send(res, 400, { error: e.message }); }
      }
      const st = remoteStatus();
      if (remoteReq) delete st.password;
      return send(res, 200, { ...st, isRemote: remoteReq });
    }    // ---------- 실시간 미러링 · 빠른 입력 · 녹화 ----------
    if (p === '/api/mirror') return mirror.stream(q.serial || '', req, res, q.quality || 'mid');
    if (p === '/api/mirror/size') return send(res, 200, await mirror.streamSize(q.serial || '', q.quality || 'mid'));
    if (p === '/api/fast-input') {
      const b = await readBody(req);
      const n = v => Math.round(Number(v) || 0);
      if (b.type === 'tap' || b.type === 'swipe') return send(res, 200, { ok: true, via: await mirror.fastTouch(q.serial || b.serial || '', b) });
      const cmd = b.type === 'key' ? `input keyevent ${engine.KEYCODES[b.key] !== undefined ? engine.KEYCODES[b.key] : n(b.key)}`
        : b.type === 'text' && /^[\x20-\x7e]*$/.test(String(b.text)) ? `input text ${adb.shq(String(b.text).replace(/ /g, '%s'))}`
        : null;
      if (!cmd) return send(res, 400, { error: 'bad input' });
      mirror.fastInput(q.serial || b.serial || '', cmd);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/record/start') return send(res, 200, mirror.startRecording(q.serial || '', { name: q.name || 'rec' }));
    if (p === '/api/record/stop') return send(res, 200, { files: await mirror.stopRecording(q.serial || '') });
    if (p === '/api/record/status') return send(res, 200, mirror.recording(q.serial || ''));
    if (p === '/api/capture') {
      const dir = path.join(adb.DATA, 'screenshots'); fs.mkdirSync(dir, { recursive: true });
      const d = new Date(), z = v => String(v).padStart(2, '0');
      const file = path.join(dir, `capture_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`);
      fs.writeFileSync(file, await dev.screenshotPng());
      return send(res, 200, { file });
    }
    if (p === '/api/foreground') return send(res, 200, await dev.foregroundApp().catch(() => ({})));
    if (p === '/api/ocr') {
      const r = await ocr.recognizePng(await dev.screenshotPng(), q.lang || '');
      return send(res, 200, { w: r.w, h: r.h, lines: r.lines.map(l => ({ text: l.text, box: l.box })) });
    }    if (p === '/api/open-folder') {
      const dir = path.join(adb.DATA, ['screenshots', 'recordings', 'crawl', 'projects', 'downloads'].includes(q.name) ? q.name : '');
      fs.mkdirSync(dir, { recursive: true });
      execFile(process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open', [dir], () => {});
      return send(res, 200, { ok: true, dir });
    }

    // ---------- 웹 크롤러 (휴대폰 크롬) ----------
    if (p.startsWith('/api/web/')) {
      const b = req.method === 'POST' ? await readBody(req) : q;
      const c = crawl.chrome(b.serial || q.serial || '');
      switch (p) {
        case '/api/web/info': return send(res, 200, await c.info());
        case '/api/web/open': { const ok = await c.open(b.url, b.newTab); return send(res, 200, { ok, ...(await c.info()) }); }
        case '/api/web/back': await c.back(); return send(res, 200, await c.info());
        case '/api/web/analyze': return send(res, 200, await c.call('analyze'));
        case '/api/web/query': {
          const m = b.mode;
          const r = m === 'rows' ? await c.call('rows', b.sel, b.fields || '')
            : m === 'table' ? await c.call('table', b.sel || 'table')
            : m === 'count' ? await c.call('count', b.sel)
            : m === 'get' ? await c.call('get', b.sel)
            : m === 'click' ? await c.call('click', b.sel)
            : await c.call('list', b.sel);
          return send(res, 200, { result: r });
        }
        case '/api/web/save': {
          const f = b.format === 'json' ? crawl.saveJson(b.file, b.data) : crawl.saveCsv(b.file, b.data, { header: b.header || null });
          return send(res, 200, { file: f });
        }
      }
      return send(res, 404, { error: 'unknown api' });
    }
    if (p === '/api/crawl') return send(res, 200, { dir: crawl.RESULTS(), files: crawl.listResults() });
    if (p === '/api/crawl/open-folder') {
      fs.mkdirSync(crawl.RESULTS(), { recursive: true });
      execFile(process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open', [crawl.RESULTS()], () => {});
      return send(res, 200, { ok: true });
    }
    if (p.startsWith('/api/crawl/')) {
      const name = path.basename(decodeURIComponent(p.slice(11)));
      if (req.method === 'DELETE') { fs.rmSync(path.join(crawl.RESULTS(), name), { force: true }); return send(res, 200, { ok: true }); }
      const file = path.join(crawl.RESULTS(), name);
      if (!fs.existsSync(file)) return send(res, 404, { error: 'not found' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(name)] || 'text/plain; charset=utf-8', 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}` });
      return fs.createReadStream(file).pipe(res);
    }

    switch (p) {
      case '/api/events': {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify({ type: 'status', running: engine.isRunning() })}\n\n`);
        for (const ev of logHistory.slice(-50)) res.write(`data: ${JSON.stringify(ev)}\n\n`);
        clients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => { clients.delete(res); clearInterval(ping); });
        return;
      }
      case '/api/config':
        if (req.method === 'POST') {
          const b = await readBody(req);
          if (b.adbPath !== undefined) adb.config.adbPath = b.adbPath;
          if (b.pollInterval) adb.config.pollInterval = Number(b.pollInterval);
          adb.saveConfig(); adb.resetAdbPath();
        }
        return send(res, 200, { ...adb.config, resolved: adb.adbBin() });
      case '/api/setup-adb':
        return send(res, 200, { path: await setupAdb() });
      case '/api/devices':
        return send(res, 200, await adb.devices());
      case '/api/connect': {
        const b = await readBody(req);
        return send(res, 200, { out: String(await adb.run(['connect', b.address], { ignoreError: true, timeout: 15000 })).trim() });
      }
      case '/api/pair': {
        const b = await readBody(req);
        return send(res, 200, { out: String(await adb.run(['pair', b.address, b.code], { ignoreError: true, timeout: 20000 })).trim() });
      }
      case '/api/tcpip': {
        const out = await dev.adb(['tcpip', '5555'], { ignoreError: true });
        const ip = await dev.ipAddress();
        return send(res, 200, { out: String(out).trim(), ip });
      }
      case '/api/state': {
        const safe = pr => pr.catch(() => null);
        const [fg, bat, br, scr, wifi, ori, vol, model, ver] = await Promise.all([
          safe(dev.foregroundApp()), safe(dev.battery()), safe(dev.brightness()), safe(dev.screenOn()),
          safe(dev.wifiConnected()), safe(dev.orientation()), safe(dev.volume(3)), safe(dev.prop('ro.product.model')), safe(dev.prop('ro.build.version.release')),
        ]);
        const light = q.light === '1' ? await safe(dev.ambientLight()) : undefined;
        return send(res, 200, { fg, battery: bat, brightness: br, screenOn: scr, wifi, orientation: ori, volume: vol, light, model, android: ver });
      }
      case '/api/packages': {
        const out = await dev.shell(q.all === '1' ? 'pm list packages' : 'pm list packages -3', { ignoreError: true });
        return send(res, 200, out.split('\n').map(l => l.replace('package:', '').trim()).filter(Boolean).sort());
      }
      case '/api/screenshot':
        return send(res, 200, await dev.screenshotPng(), 'image/png');
      case '/api/size':
        return send(res, 200, await dev.screenSize());
      case '/api/ui-at': {
        const x = +q.x, y = +q.y;
        const nodes = (await dev.uiDump()).filter(n => n.rect && x >= n.rect.x1 && x <= n.rect.x2 && y >= n.rect.y1 && y <= n.rect.y2);
        nodes.sort((a, b) => (a.rect.x2 - a.rect.x1) * (a.rect.y2 - a.rect.y1) - (b.rect.x2 - b.rect.x1) * (b.rect.y2 - b.rect.y1));
        const pick = nodes.find(n => n.text || n['content-desc'] || n['resource-id']) || nodes[0] || null;
        return send(res, 200, pick && { text: pick.text, id: pick['resource-id'], desc: pick['content-desc'], cls: pick.class, pkg: pick.package, rect: pick.rect });
      }
      case '/api/input': {
        const b = await readBody(req);
        const n = v => Math.round(Number(v) || 0);
        if (b.type === 'tap') await dev.shell(`input tap ${n(b.x)} ${n(b.y)}`);
        else if (b.type === 'swipe') await dev.shell(`input swipe ${n(b.x1)} ${n(b.y1)} ${n(b.x2)} ${n(b.y2)} ${n(b.ms) || 300}`);
        else if (b.type === 'key') await dev.shell(`input keyevent ${engine.KEYCODES[b.key] !== undefined ? engine.KEYCODES[b.key] : n(b.key)}`);
        return send(res, 200, { ok: true });
      }
      case '/api/shell': {
        const b = await readBody(req);
        return send(res, 200, { out: await dev.shell(String(b.cmd), { ignoreError: true, withErr: true, timeout: 60000 }) });
      }
      case '/api/run': {
        const b = await readBody(req);
        engine.runProgram(String(b.code || ''), b.serial || '');
        return send(res, 200, { ok: true });
      }
      case '/api/stop':
        engine.stopProgram();
        return send(res, 200, { ok: true });
      case '/api/status':
        return send(res, 200, { running: engine.isRunning() });
      case '/api/projects':
        return send(res, 200, fs.readdirSync(PROJECTS).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)));
    }
    if (p.startsWith('/api/projects/')) {
      const name = safeName(decodeURIComponent(p.slice(14)));
      const file = path.join(PROJECTS, name + '.json');
      if (req.method === 'POST') { fs.writeFileSync(file, JSON.stringify(await readBody(req), null, 1)); return send(res, 200, { ok: true }); }
      if (req.method === 'DELETE') { fs.existsSync(file) && fs.unlinkSync(file); return send(res, 200, { ok: true }); }
      if (!fs.existsSync(file)) return send(res, 404, { error: '없음' });
      return send(res, 200, JSON.parse(fs.readFileSync(file, 'utf8')));
    }
    if (p.startsWith('/api/examples/')) return serveFile(res, path.join(ROOT, 'examples'), safeName(decodeURIComponent(p.slice(14))) + '.json');
    if (p === '/api/examples') return send(res, 200, fs.existsSync(path.join(ROOT, 'examples')) ? fs.readdirSync(path.join(ROOT, 'examples')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)) : []);
    send(res, 404, { error: 'unknown api' });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
}
const server = http.createServer(handle);

// ---------- 다른 PC 에서 접속 (웹 서버 모드) ----------
// 이 PC 의 앱은 127.0.0.1 로만 쓰고, 켜면 같은 네트워크의 다른 PC 가 http://<이 PC IP>:<포트> 로 접속할 수 있습니다.
// 휴대폰을 조작할 수 있으므로 반드시 아이디·비밀번호(HTTP 기본 인증)를 거칩니다.
const os = require('os');
const crypto = require('crypto');
let remoteServer = null;
function remoteCfg() {
  const r = adb.config.remote || {};
  return { enabled: !!r.enabled, port: Number(r.port) || 8790, user: r.user || 'admin', password: r.password || '' };
}
function lanUrls(port) {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)) out.push({ name, url: `http://${a.address}:${port}` });
  }
  return out;
}
function remoteStatus() {
  const c = remoteCfg();
  return { ...c, password: c.password, running: !!(remoteServer && remoteServer.listening), urls: remoteServer && remoteServer.listening ? lanUrls(c.port) : [] };
}
function checkAuth(req) {
  const c = remoteCfg();
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ') || !c.password) return false;
  const [u, ...rest] = Buffer.from(h.slice(6), 'base64').toString('utf8').split(':');
  const a = Buffer.from(u + ':' + rest.join(':')), b = Buffer.from(c.user + ':' + c.password);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const failures = new Map(); // ip -> { n, until } 비밀번호 무작위 대입 막기
function remoteHandle(req, res) {
  req.socket.adbRemote = true;
  const ip = req.socket.remoteAddress || '';
  const f = failures.get(ip);
  if (f && f.until > Date.now()) { res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('잠시 후 다시 시도하세요'); }
  if (!checkAuth(req)) {
    if (req.headers.authorization) { const n = (f ? f.n : 0) + 1; failures.set(ip, { n, until: n >= 5 ? Date.now() + 60000 : 0 }); }
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="ADB Blocks", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('아이디와 비밀번호가 필요합니다');
  }
  failures.delete(ip);
  return handle(req, res);
}
function startRemote() {
  return new Promise((resolve, reject) => {
    stopRemote();
    const c = remoteCfg();
    if (!c.password) return reject(new Error('비밀번호를 정하세요'));
    const s = http.createServer(remoteHandle);
    s.once('error', e => reject(new Error(e.code === 'EADDRINUSE' ? `포트 ${c.port} 를 이미 다른 프로그램이 쓰고 있습니다` : e.message)));
    s.listen(c.port, '0.0.0.0', () => { remoteServer = s; resolve(remoteStatus()); });
  });
}
function stopRemote() { if (remoteServer) { try { remoteServer.close(); remoteServer.closeAllConnections && remoteServer.closeAllConnections(); } catch (_) {} remoteServer = null; } }
// 지정 포트가 사용 중이면 다음 포트를 시도합니다. 실제 포트를 돌려줍니다.
function start(port = PORT, tries = 10) {
  return new Promise((resolve, reject) => {
    const onErr = e => {
      server.removeListener('error', onErr);
      if (e.code === 'EADDRINUSE' && tries > 1) resolve(start(port + 1, tries - 1));
      else reject(e);
    };
    server.once('error', onErr);
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', onErr);
      adb.config.port = port;
      resolve(port);
    });
  });
}

// 앱이 켜질 때 원격 접속이 켜져 있으면 같이 시작
async function startAll(port) {
  const p = await start(port);
  if (remoteCfg().enabled) startRemote().then(s => console.log('  다른 PC 접속: ' + s.urls.map(u => u.url).join(', '))).catch(e => console.error('  원격 접속 시작 실패: ' + e.message));
  return p;
}

module.exports = { start: startAll, server, remoteStatus, _remoteHandle: remoteHandle }; // _remoteHandle: 인증 테스트용

if (require.main === module) {
  startAll().then(port => {
    const u = `http://localhost:${port}`;
    console.log(`\n  ADB 블록 자동화 실행 중 → ${u}\n  (이 창을 닫으면 자동화도 멈춥니다)\n`);
    if (!process.argv.includes('--no-open')) {
      const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
      execFile(opener[0], opener[1], () => {});
    }
  }).catch(e => { console.error(e.message); process.exit(1); });
}
