// 빠른 터치: /dev/input/eventN 터치스크린에 리눅스 입력 이벤트를 직접 써 넣습니다.
// `input tap` 은 매번 자바 프로세스를 띄워 0.3~0.5초 걸리지만, 이 방식은 수십 ms 안에 반응합니다.
// 쓸 수 없는 기기(권한 없음 등)는 자동으로 `input` 명령으로 대신합니다.
'use strict';
const { Device } = require('./adb');

const EV_SYN = 0, EV_KEY = 1, EV_ABS = 3;
const SYN_REPORT = 0, BTN_TOUCH = 0x14a;
const ABS = { SLOT: 0x2f, TOUCH_MAJOR: 0x30, POSITION_X: 0x35, POSITION_Y: 0x36, TRACKING_ID: 0x39, PRESSURE: 0x3a };

const cache = new Map(); // serial -> info | null

async function detect(serial) {
  const k = serial || '';
  if (cache.has(k)) return cache.get(k);
  const d = new Device(serial);
  let info = null;
  try {
    const out = await d.shell('getevent -pl 2>/dev/null', { ignoreError: true, timeout: 8000 });
    // 장치별로 나눠 ABS_MT_POSITION_X 가 있는 첫 장치를 터치스크린으로
    for (const part of out.split(/add device \d+: /).slice(1)) {
      const dev = (part.match(/^(\/dev\/input\/event\d+)/) || [])[1];
      const mx = part.match(/ABS_MT_POSITION_X\s*:.*?max (\d+)/);
      const my = part.match(/ABS_MT_POSITION_Y\s*:.*?max (\d+)/);
      if (!dev || !mx || !my) continue;
      info = {
        dev, maxX: +mx[1], maxY: +my[1],
        btnTouch: /BTN_TOUCH/.test(part), slot: /ABS_MT_SLOT/.test(part),
        pressure: /ABS_MT_PRESSURE/.test(part), major: /ABS_MT_TOUCH_MAJOR/.test(part),
      };
      break;
    }
    if (info) {
      const abi = await d.prop('ro.product.cpu.abi');
      info.size = /64/.test(abi) ? 24 : 16; // struct input_event 크기
      const ok = await d.shell(`[ -w ${info.dev} ] && echo yes`, { ignoreError: true });
      if (!/yes/.test(ok)) info = null;
    }
  } catch (_) { info = null; }
  cache.set(k, info);
  return info;
}

function ev(info, type, code, value) {
  const b = Buffer.alloc(info.size);
  const o = info.size - 8;
  b.writeUInt16LE(type, o); b.writeUInt16LE(code, o + 2); b.writeInt32LE(value, o + 4);
  return b;
}
// 바이트 → printf 용 \ooo (8진수) 문자열
const toPrintf = buf => Array.from(buf, x => '\\' + x.toString(8).padStart(3, '0')).join('');

let trackingId = 100;
function frameDown(info, x, y, first) {
  const parts = [];
  if (info.slot) parts.push(ev(info, EV_ABS, ABS.SLOT, 0));
  if (first) parts.push(ev(info, EV_ABS, ABS.TRACKING_ID, ++trackingId % 65000));
  parts.push(ev(info, EV_ABS, ABS.POSITION_X, x), ev(info, EV_ABS, ABS.POSITION_Y, y));
  if (first && info.major) parts.push(ev(info, EV_ABS, ABS.TOUCH_MAJOR, 6));
  if (first && info.pressure) parts.push(ev(info, EV_ABS, ABS.PRESSURE, 60));
  if (first && info.btnTouch) parts.push(ev(info, EV_KEY, BTN_TOUCH, 1));
  parts.push(ev(info, EV_SYN, SYN_REPORT, 0));
  return Buffer.concat(parts);
}
function frameUp(info) {
  const parts = [];
  if (info.slot) parts.push(ev(info, EV_ABS, ABS.SLOT, 0));
  parts.push(ev(info, EV_ABS, ABS.TRACKING_ID, -1));
  if (info.btnTouch) parts.push(ev(info, EV_KEY, BTN_TOUCH, 0));
  parts.push(ev(info, EV_SYN, SYN_REPORT, 0));
  return Buffer.concat(parts);
}

// 화면 좌표(px, 현재 회전 기준) → 터치 패널 좌표
function toPanel(info, x, y, scr) {
  const { w, h, rot = 0 } = scr; // w,h: 현재 화면 방향의 크기
  let nx = x, ny = y, nw = w, nh = h;
  if (rot === 1) { nx = h - 1 - y; ny = x; nw = h; nh = w; }
  else if (rot === 2) { nx = w - 1 - x; ny = h - 1 - y; }
  else if (rot === 3) { nx = y; ny = w - 1 - x; nw = h; nh = w; }
  return { x: Math.round(Math.max(0, Math.min(nw - 1, nx)) * info.maxX / Math.max(1, nw - 1)), y: Math.round(Math.max(0, Math.min(nh - 1, ny)) * info.maxY / Math.max(1, nh - 1)) };
}

// 한 줄 셸 스크립트로 만들기
function script(info, frames) {
  return frames.map(f => (typeof f === 'number' ? `sleep ${(f / 1000).toFixed(3)}` : `printf '${toPrintf(f)}' > ${info.dev}`)).join('; ');
}

function tapScript(info, x, y, scr, holdMs = 40) {
  const p = toPanel(info, x, y, scr);
  // 길게 누르기는 같은 자리에서 시간만 끎
  return script(info, [frameDown(info, p.x, p.y, true), holdMs, frameUp(info)]);
}

function swipeScript(info, x1, y1, x2, y2, ms, scr) {
  // printf 한 번이 약 20~30ms 걸리므로 단계 사이에 sleep 은 넣지 않고 단계 수로 속도를 맞춤
  const steps = Math.max(3, Math.min(24, Math.round(ms / 30)));
  const p0 = toPanel(info, x1, y1, scr);
  const frames = [frameDown(info, p0.x, p0.y, true)];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p = toPanel(info, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, scr);
    frames.push(frameDown(info, p.x, p.y, false));
  }
  frames.push(30, frameUp(info));
  return script(info, frames);
}

module.exports = { detect, tapScript, swipeScript, toPanel };
