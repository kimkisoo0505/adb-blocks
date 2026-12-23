// 사람처럼 동작하기: 랜덤 딜레이, 랜덤 터치 위치, 흔들리는 스와이프 등에 쓰는 도우미
'use strict';

const DEFAULTS = {
  on: false,
  minDelay: 0.6,     // 동작 사이 랜덤 대기 (초)
  maxDelay: 2.0,
  jitter: 12,        // 좌표 터치를 흔드는 범위 (px)
  typeMin: 60,       // 글자 하나 입력 간격 (ms)
  typeMax: 220,
  pauseChance: 0.12, // 가끔 길게 멈추는 확률 (읽는 척)
  readMin: 1.5,      // 페이지를 연 뒤 읽는 시간 (초)
  readMax: 4.0,
};

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(Math.ceil(a), Math.floor(b) + 1));
// 정규분포 (Box-Muller)
function gauss(mean = 0, sd = 1) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 사각형 안의 랜덤한 점: 가운데 근처가 많고 가장자리(15%)는 피함
function pointIn(r) {
  const w = Math.max(1, r.w), h = Math.max(1, r.h);
  const x = clamp(gauss(r.x + w / 2, w / 6), r.x + w * 0.15, r.x + w * 0.85);
  const y = clamp(gauss(r.y + h / 2, h / 6), r.y + h * 0.15, r.y + h * 0.85);
  return { x: Math.round(x), y: Math.round(y) };
}

// 좌표를 ±px 범위로 흔들기 (가운데에 몰리게)
function jitter(x, y, px) {
  if (!px) return { x: Math.round(x), y: Math.round(y) };
  return { x: Math.round(x + clamp(gauss(0, px / 2), -px, px)), y: Math.round(y + clamp(gauss(0, px / 2), -px, px)) };
}

// 랜덤 대기 시간(ms). 가끔(pauseChance) 2~3배 길게 멈춤
function delayMs(h, scale = 1) {
  if (!h || !h.on) return 0;
  let s = rand(h.minDelay, h.maxDelay);
  if (Math.random() < h.pauseChance) s *= rand(2, 3);
  return Math.round(s * 1000 * scale);
}

// 사람 손가락처럼 휘어지는 경로 (ease-in-out + 약간의 옆 흔들림)
function swipePath(x1, y1, x2, y2, steps) {
  const pts = [];
  const bend = gauss(0, Math.hypot(x2 - x1, y2 - y1) * 0.04);
  const nx = -(y2 - y1), ny = x2 - x1, len = Math.hypot(nx, ny) || 1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const off = Math.sin(Math.PI * t) * bend;
    pts.push({ x: Math.round(x1 + (x2 - x1) * e + (nx / len) * off), y: Math.round(y1 + (y2 - y1) * e + (ny / len) * off) });
  }
  return pts;
}

function settings(opts) {
  const h = { ...DEFAULTS, ...(opts || {}) };
  for (const k of Object.keys(DEFAULTS)) if (k !== 'on') h[k] = Number(h[k]) || 0;
  if (h.maxDelay < h.minDelay) h.maxDelay = h.minDelay;
  if (h.typeMax < h.typeMin) h.typeMax = h.typeMin;
  if (h.readMax < h.readMin) h.readMax = h.readMin;
  return h;
}

module.exports = { DEFAULTS, rand, randInt, gauss, clamp, pointIn, jitter, delayMs, swipePath, settings };
