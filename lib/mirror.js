// 실시간 화면 미러링 + 빠른 입력 + 화면 녹화
// - 미러링: 휴대폰 하드웨어 인코더(screenrecord --output-format=h264)의 H.264 스트림을 그대로 PC 로 보내고,
//   화면(app)에서 WebCodecs 로 디코딩합니다. 스크린샷 방식보다 훨씬 빠릅니다 (보통 0.1~0.3초).
//   screenrecord 는 한 번에 최대 180초라 끝나면 바로 다시 시작합니다.
// - 입력: adb shell 을 열어 둔 채로 명령을 보내 연결 지연을 줄입니다.
// - 녹화: 휴대폰에서 mp4 로 녹화 → 끝나면 PC 로 가져옵니다. 180초가 넘으면 여러 파일로 나눠 저장합니다.
'use strict';
const fs = require('fs');
const path = require('path');
const { Device, spawnAdb, DATA } = require('./adb');
const touch = require('./touch');

const sargs = serial => (serial ? ['-s', serial] : []);
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

// ---------- 미러링 ----------
const QUALITY = {
  low: { width: 480, bitrate: 2_000_000 },
  mid: { width: 720, bitrate: 4_000_000 },
  high: { width: 1080, bitrate: 8_000_000 },
};

async function streamSize(serial, quality) {
  const { w, h } = await new Device(serial).screenSize();
  const q = QUALITY[quality] || QUALITY.mid;
  const portrait = w <= h;
  const short = Math.min(q.width, Math.min(w, h));
  const scale = short / Math.min(w, h);
  const even = v => Math.max(2, Math.round(v / 8) * 8); // 인코더가 좋아하는 8의 배수
  const sw = even(w * scale), sh = even(h * scale);
  return { devW: w, devH: h, w: sw, h: sh, bitrate: q.bitrate, portrait };
}

// res 에 raw H.264(Annex B) 를 계속 써 줍니다. req 가 닫히면 멈춥니다.
async function stream(serial, req, res, quality) {
  const s = await streamSize(serial, quality);
  res.writeHead(200, {
    'Content-Type': 'video/h264', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no',
    'X-Dev-Size': `${s.devW}x${s.devH}`, 'X-Stream-Size': `${s.w}x${s.h}`, 'Access-Control-Expose-Headers': 'X-Dev-Size, X-Stream-Size',
  });
  try { res.socket.setNoDelay(true); } catch (_) {} // 작은 조각도 바로 보냄 (지연 줄이기)
  let closed = false, proc = null, fails = 0;
  const start = () => {
    if (closed) return;
    const began = Date.now();
    proc = spawnAdb(sargs(serial).concat(['exec-out', `screenrecord --output-format=h264 --bit-rate ${s.bitrate} --size ${s.w}x${s.h} -`]));
    proc.stdout.on('data', c => { if (!closed) res.write(c); });
    proc.stderr.on('data', () => {});
    proc.on('exit', () => {
      proc = null;
      if (closed) return;
      fails = Date.now() - began < 2000 ? fails + 1 : 0;
      if (fails > 5) { closed = true; res.end(); return; } // 기기가 지원하지 않음
      setTimeout(start, fails ? 500 : 50);
    });
  };
  start();
  req.on('close', () => { closed = true; if (proc) try { proc.kill(); } catch (_) {} });
}

// ---------- 빠른 입력 (열어 둔 adb shell) ----------
const shells = new Map();
function fastShell(serial) {
  const k = serial || '';
  let sh = shells.get(k);
  if (sh && !sh.killed && sh.exitCode === null) return sh;
  sh = spawnAdb(sargs(serial).concat(['shell']));
  sh.stdout.on('data', () => {}); sh.stderr.on('data', () => {});
  sh.on('exit', () => { if (shells.get(k) === sh) shells.delete(k); });
  shells.set(k, sh);
  return sh;
}
function fastInput(serial, cmd) {
  // 명령은 ( ) & 로 백그라운드 실행 → 앞 명령이 끝나기 전에도 다음 입력이 들어감
  fastShell(serial).stdin.write('(' + cmd + ') &\n');
}

// 화면 크기·회전 (3초 캐시)
const scrCache = new Map();
async function screenInfo(serial) {
  const k = serial || '', c = scrCache.get(k);
  if (c && Date.now() - c.t < 3000) return c.v;
  const d = new Device(serial);
  const [{ w, h }, rot] = await Promise.all([d.screenSize(), d.orientation().catch(() => 0)]);
  const v = rot % 2 ? { w: Math.max(w, h), h: Math.min(w, h), rot } : { w: Math.min(w, h), h: Math.max(w, h), rot };
  scrCache.set(k, { t: Date.now(), v });
  return v;
}

// 탭·스와이프: 터치스크린에 직접 쓰기가 되면 그걸로, 아니면 input 명령
async function fastTouch(serial, b) {
  const n = v => Math.round(Number(v) || 0);
  const info = await touch.detect(serial);
  if (info) {
    const scr = await screenInfo(serial);
    const s = b.type === 'tap' ? touch.tapScript(info, n(b.x), n(b.y), scr, n(b.hold) || 40)
      : touch.swipeScript(info, n(b.x1), n(b.y1), n(b.x2), n(b.y2), n(b.ms) || 250, scr);
    fastInput(serial, s);
    return 'raw';
  }
  fastInput(serial, b.type === 'tap' ? (b.hold > 400 ? `input swipe ${n(b.x)} ${n(b.y)} ${n(b.x)} ${n(b.y)} ${n(b.hold)}` : `input tap ${n(b.x)} ${n(b.y)}`)
    : `input swipe ${n(b.x1)} ${n(b.y1)} ${n(b.x2)} ${n(b.y2)} ${n(b.ms) || 250}`);
  return 'input';
}

// ---------- 화면 녹화 ----------
const recs = new Map(); // serial -> { parts, started, proc, stopping }
function recording(serial) { const r = recs.get(serial || ''); return r ? { on: true, started: r.started, seconds: Math.round((Date.now() - r.started) / 1000) } : { on: false }; }

function startRecording(serial, opts = {}) {
  const k = serial || '';
  if (recs.has(k)) return recording(serial);
  const r = { parts: [], started: Date.now(), proc: null, stopping: false, name: String(opts.name || 'rec').replace(/[\\/:*?"<>|\s]/g, '_'), max: Number(opts.maxSec) || 0 };
  recs.set(k, r);
  const next = () => {
    if (r.stopping) return;
    const remote = `/sdcard/adbblocks_rec_${Date.now()}.mp4`;
    r.parts.push(remote);
    const bitrate = opts.bitrate ? ` --bit-rate ${Number(opts.bitrate)}` : '';
    r.pid = 0;
    r.proc = spawnAdb(sargs(serial).concat(['shell', `screenrecord${bitrate} --time-limit 180 ${remote} & echo PID:$!; wait`]));
    r.proc.stdout.on('data', c => { const m = String(c).match(/PID:(\d+)/); if (m) r.pid = +m[1]; }); r.proc.stderr.on('data', () => {});
    r.proc.on('exit', () => { r.proc = null; if (!r.stopping) setTimeout(next, 100); else if (r.onStopped) r.onStopped(); });
  };
  next();
  if (r.max > 0) r.timer = setTimeout(() => stopRecording(serial).catch(() => {}), r.max * 1000);
  return recording(serial);
}

async function stopRecording(serial) {
  const k = serial || '';
  const r = recs.get(k);
  if (!r) return [];
  if (r.stopPromise) return r.stopPromise;
  r.stopping = true; clearTimeout(r.timer);
  r.stopPromise = (async () => {
    const d = new Device(serial);
    // SIGINT 로 끝내야 mp4 가 정상 마무리됩니다. 녹화 프로세스만 끝냄 (실시간 화면은 그대로)
    await new Promise(res => { r.onStopped = res; d.shell(r.pid ? `kill -2 ${r.pid}` : 'true', { ignoreError: true }); setTimeout(res, 4000); if (!r.proc) res(); });
    await new Promise(res => setTimeout(res, 600));
    const dir = path.join(DATA, 'recordings'); fs.mkdirSync(dir, { recursive: true });
    const files = [];
    const base = `${r.name}_${stamp()}`;
    for (let i = 0; i < r.parts.length; i++) {
      const local = path.join(dir, r.parts.length > 1 ? `${base}_${i + 1}.mp4` : `${base}.mp4`);
      await d.adb(['pull', r.parts[i], local], { timeout: 300000, ignoreError: true });
      await d.shell(`rm -f ${r.parts[i]}`, { ignoreError: true });
      if (fs.existsSync(local) && fs.statSync(local).size > 0) files.push(local);
    }
    recs.delete(k);
    return files;
  })();
  return r.stopPromise;
}

module.exports = { stream, streamSize, fastInput, fastTouch, screenInfo, startRecording, stopRecording, recording, QUALITY };
