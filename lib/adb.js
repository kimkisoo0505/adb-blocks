// ADB 래퍼: adb 실행 파일 탐색, 명령 실행, 기기 상태 조회 등
'use strict';
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
// 사용자 데이터(설정, 프로젝트, 스크린샷, ADB) 위치. 데스크톱 앱은 문서 폴더를 씁니다.
const DATA = process.env.ADB_BLOCKS_DATA || ROOT;
fs.mkdirSync(DATA, { recursive: true });
const CONFIG_FILE = path.join(DATA, 'config.json');

let config = { adbPath: '', pollInterval: 1500 };
try { Object.assign(config, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))); } catch (_) {}

function saveConfig() {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

function candidateAdbPaths() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const list = [];
  if (config.adbPath) list.push(config.adbPath);
  list.push(path.join(DATA, 'tools', 'platform-tools', exe));
  if (DATA !== ROOT) list.push(path.join(ROOT, 'tools', 'platform-tools', exe));
  const local = process.env.LOCALAPPDATA || '';
  if (local) list.push(path.join(local, 'Android', 'Sdk', 'platform-tools', exe));
  if (process.env.ANDROID_HOME) list.push(path.join(process.env.ANDROID_HOME, 'platform-tools', exe));
  if (process.env.ANDROID_SDK_ROOT) list.push(path.join(process.env.ANDROID_SDK_ROOT, 'platform-tools', exe));
  list.push(path.join(os.homedir(), 'Library', 'Android', 'sdk', 'platform-tools', exe));
  list.push(path.join(os.homedir(), 'Android', 'Sdk', 'platform-tools', exe));
  return list;
}

let resolvedAdb = null;
function adbBin() {
  if (resolvedAdb && fs.existsSync(resolvedAdb)) return resolvedAdb;
  for (const p of candidateAdbPaths()) {
    if (p && fs.existsSync(p)) { resolvedAdb = p; return p; }
  }
  resolvedAdb = 'adb'; // PATH 에 있다고 가정
  return resolvedAdb;
}
function resetAdbPath() { resolvedAdb = null; }

// 셸 인용: 기기 측 sh 에 안전하게 문자열 전달
function shq(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

function run(args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(adbBin(), args, {
      encoding: opts.binary ? 'buffer' : 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      timeout: opts.timeout || 30000,
      windowsHide: true,
    }, (err, stdout, stderr) => {
      if (err && !opts.ignoreError) {
        const msg = (stderr && stderr.toString().trim()) || err.message;
        if (err.code === 'ENOENT') return reject(new Error('adb 를 찾을 수 없습니다. 설정에서 ADB 경로를 지정하거나 "ADB 자동 설치"를 누르세요.'));
        return reject(new Error(msg));
      }
      if (opts.withErr && !opts.binary && stderr) return resolve(stdout + stderr);
      resolve(stdout);
    });
  });
}

async function devices() {
  const out = await run(['devices', '-l']);
  return out.split(/\r?\n/).slice(1).map(l => l.trim()).filter(Boolean).map(l => {
    const parts = l.split(/\s+/);
    const info = { serial: parts[0], state: parts[1] };
    for (const p of parts.slice(2)) {
      const [k, v] = p.split(':');
      if (v) info[k] = v;
    }
    return info;
  });
}

class Device {
  constructor(serial) { this.serial = serial; }
  args(a) { return this.serial ? ['-s', this.serial, ...a] : a; }
  adb(a, opts) { return run(this.args(a), opts); }
  async shell(cmd, opts) {
    const out = await this.adb(['shell', cmd], opts);
    return typeof out === 'string' ? out.replace(/\r\n/g, '\n') : out;
  }
  execOut(cmd, opts) { return this.adb(['exec-out', cmd], { binary: true, ...opts }); }

  // ---------- 상태 조회 ----------
  async foregroundApp() {
    const out = await this.shell("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'", { ignoreError: true });
    const m = /mCurrentFocus=.*?\s([A-Za-z0-9_.]+)\/([A-Za-z0-9_.$]+)/.exec(out) ||
              /mFocusedApp=.*?\s([A-Za-z0-9_.]+)\/([A-Za-z0-9_.$]+)/.exec(out);
    if (m) return { pkg: m[1], activity: m[2] };
    const out2 = await this.shell("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'", { ignoreError: true });
    const m2 = /\s([A-Za-z0-9_.]+)\/([A-Za-z0-9_.$]+)/.exec(out2);
    return m2 ? { pkg: m2[1], activity: m2[2] } : { pkg: '', activity: '' };
  }
  async screenOn() {
    const out = await this.shell("dumpsys power | grep -E 'mWakefulness=|Display Power: state='", { ignoreError: true });
    if (/mWakefulness=Awake/.test(out) || /state=ON/.test(out)) return true;
    return false;
  }
  async locked() {
    const out = await this.shell("dumpsys window | grep -E 'mDreamingLockscreen|isStatusBarKeyguard|mShowingLockscreen|showing='", { ignoreError: true });
    return /mDreamingLockscreen=true|isStatusBarKeyguard=true|mShowingLockscreen=true/.test(out);
  }
  async battery() {
    const out = await this.shell('dumpsys battery', { ignoreError: true });
    const g = k => { const m = new RegExp('^\\s*' + k + ':\\s*(.+)$', 'm').exec(out); return m ? m[1].trim() : ''; };
    const level = parseInt(g('level'), 10);
    const charging = g('AC powered') === 'true' || g('USB powered') === 'true' || g('Wireless powered') === 'true' || g('status') === '2';
    const temp = parseInt(g('temperature'), 10);
    return { level: isNaN(level) ? -1 : level, charging, temperature: isNaN(temp) ? null : temp / 10 };
  }
  async brightness() {
    const v = (await this.shell('settings get system screen_brightness', { ignoreError: true })).trim();
    const n = parseInt(v, 10);
    return isNaN(n) ? -1 : n;
  }
  // 주변광 센서(lux). 기기마다 출력 형식이 달라 여러 패턴 시도
  async ambientLight() {
    const out = await this.shell('dumpsys sensorservice', { ignoreError: true, timeout: 15000 });
    const lines = out.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/light/i.test(l) && /(last \d+ events|events)/i.test(l) && !/proximity/i.test(l)) {
        for (let j = i + 1; j < Math.min(i + 15, lines.length); j++) {
          const m = /\)\s*(-?\d+(?:\.\d+)?)/.exec(lines[j]);
          if (m) {
            // 가장 최근 이벤트 = 블록 내 마지막 줄 → 계속 갱신
            let last = parseFloat(m[1]);
            for (let k = j + 1; k < Math.min(i + 15, lines.length); k++) {
              const mk = /^\s*\d+\s*\(.*?\)\s*(-?\d+(?:\.\d+)?)/.exec(lines[k]);
              if (mk) last = parseFloat(mk[1]); else break;
            }
            return last;
          }
        }
      }
    }
    // 대체: 디스플레이 서비스의 주변광 값
    const out2 = await this.shell("dumpsys display | grep -iE 'mAmbientLux|AmbientLux='", { ignoreError: true });
    const m2 = /AmbientLux[=:]\s*(-?\d+(?:\.\d+)?)/i.exec(out2);
    return m2 ? parseFloat(m2[1]) : -1;
  }
  async wifiConnected() {
    const out = await this.shell('ip -f inet addr show wlan0', { ignoreError: true });
    return /inet\s+\d+\.\d+\.\d+\.\d+/.test(out);
  }
  async ipAddress() {
    const out = await this.shell('ip -f inet addr show wlan0', { ignoreError: true });
    const m = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(out);
    return m ? m[1] : '';
  }
  async orientation() {
    const out = await this.shell("dumpsys input | grep -m1 SurfaceOrientation", { ignoreError: true });
    const m = /SurfaceOrientation:\s*(\d)/.exec(out);
    if (m) return parseInt(m[1], 10);
    const out2 = await this.shell("dumpsys window displays | grep -m1 mCurrentRotation", { ignoreError: true });
    const m2 = /mCurrentRotation=(?:ROTATION_)?(\d+)/.exec(out2);
    if (!m2) return 0;
    const r = parseInt(m2[1], 10);
    return r > 3 ? r / 90 : r;
  }
  async callState() {
    // 0=대기, 1=전화 수신 중(울림), 2=통화 중
    const out = await this.shell("dumpsys telephony.registry | grep -m1 mCallState", { ignoreError: true });
    const m = /mCallState=(\d)/.exec(out);
    return m ? parseInt(m[1], 10) : 0;
  }
  async notifications() {
    const out = await this.shell("dumpsys notification --noredact | grep -E 'NotificationRecord|android.title=|android.text=|android.bigText='", { ignoreError: true, timeout: 15000 });
    const list = [];
    let cur = null;
    for (const line of out.split('\n')) {
      const rec = /NotificationRecord\(.*?pkg=([^\s]+)/.exec(line);
      if (rec) { cur = { pkg: rec[1], title: '', text: '' }; list.push(cur); continue; }
      if (!cur) continue;
      const t = /android\.title=\w*\s*\((.*)\)\s*$/.exec(line);
      if (t && !cur.title) cur.title = t[1];
      const x = /android\.(?:text|bigText)=\w*\s*\((.*)\)\s*$/.exec(line);
      if (x && !cur.text) cur.text = x[1];
    }
    return list.filter(n => n.title || n.text);
  }
  async volume(stream = 3) {
    if (this.noMediaSession) { const o = await this.shell(`media volume --stream ${stream} --get`, { ignoreError: true }); const mm = /volume is (\d+)/.exec(o); return mm ? +mm[1] : -1; }
    let out = await this.shell(`cmd media_session volume --stream ${stream} --get`, { ignoreError: true, withErr: true });
    if (/No shell command/.test(out)) this.noMediaSession = true;
    let m = /volume is (\d+)/.exec(out);
    if (!m) { out = await this.shell(`media volume --stream ${stream} --get`, { ignoreError: true }); m = /volume is (\d+)/.exec(out); }
    return m ? parseInt(m[1], 10) : -1;
  }
  async setVolume(stream, v) {
    const out = await this.shell(`cmd media_session volume --stream ${stream} --set ${v}`, { ignoreError: true, withErr: true });
    if (/No shell command|Error|Unknown|not found/i.test(out) || !/volume/i.test(out)) await this.shell(`media volume --stream ${stream} --set ${v}`, { ignoreError: true });
  }
  async screenSize() {
    const out = await this.shell('wm size', { ignoreError: true });
    const m = /Override size:\s*(\d+)x(\d+)/.exec(out) || /Physical size:\s*(\d+)x(\d+)/.exec(out);
    return m ? { w: +m[1], h: +m[2] } : { w: 0, h: 0 };
  }
  async prop(name) { return (await this.shell('getprop ' + shq(name), { ignoreError: true })).trim(); }

  // ---------- UI 자동화 (uiautomator) ----------
  async uiDump() {
    await this.shell('uiautomator dump /sdcard/__adbblocks_ui.xml', { ignoreError: true, timeout: 20000 });
    const xml = await this.shell('cat /sdcard/__adbblocks_ui.xml', { ignoreError: true });
    const nodes = [];
    const re = /<node\s([^>]*?)\/?>/g;
    let m;
    while ((m = re.exec(xml))) {
      const attrs = {};
      m[1].replace(/([\w-]+)="([^"]*)"/g, (_, k, v) => { attrs[k] = decodeXml(v); });
      const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(attrs.bounds || '');
      if (b) attrs.rect = { x1: +b[1], y1: +b[2], x2: +b[3], y2: +b[4], cx: Math.round((+b[1] + +b[3]) / 2), cy: Math.round((+b[2] + +b[4]) / 2) };
      nodes.push(attrs);
    }
    return nodes;
  }
  async findElement(by, value, exact = false) {
    const nodes = await this.uiDump();
    const key = { text: 'text', id: 'resource-id', desc: 'content-desc', any: null }[by] || 'text';
    const match = s => exact ? s === value : (s || '').toLowerCase().includes(String(value).toLowerCase());
    return nodes.find(n => n.rect && (key ? match(n[key]) : (match(n.text) || match(n['content-desc']) || match(n['resource-id'])))) || null;
  }

  // ---------- 화면 캡처 ----------
  async screenshotPng() { return this.execOut('screencap -p', { timeout: 30000 }); }
  async screenshotRaw() {
    const buf = await this.execOut('screencap', { timeout: 30000 });
    const w = buf.readUInt32LE(0), h = buf.readUInt32LE(4);
    const header = buf.length - w * h * 4;
    if (w <= 0 || h <= 0 || header < 12 || header > 64) throw new Error('raw 스크린샷 파싱 실패');
    return { w, h, header, buf };
  }
  async pixel(x, y) {
    const { w, h, header, buf } = await this.screenshotRaw();
    if (x < 0 || y < 0 || x >= w || y >= h) return '#000000';
    const o = header + (y * w + x) * 4;
    return '#' + [buf[o], buf[o + 1], buf[o + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  async screenLuma() {
    const { w, h, header, buf } = await this.screenshotRaw();
    let sum = 0, n = 0;
    const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 20000)));
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const o = header + (y * w + x) * 4;
      sum += 0.299 * buf[o] + 0.587 * buf[o + 1] + 0.114 * buf[o + 2]; n++;
    }
    return Math.round(sum / n);
  }
}

function decodeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
}

function spawnAdb(args) {
  return spawn(adbBin(), args, { windowsHide: true });
}

module.exports = { config, saveConfig, adbBin, resetAdbPath, run, devices, Device, shq, spawnAdb, ROOT, DATA };
