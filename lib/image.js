// 이미지 찾기: 저장해 둔 그림(템플릿)이 휴대폰 화면 어디에 있는지 찾음 (정규화 상관계수, 거친 탐색 → 정밀 탐색)
'use strict';
const fs = require('fs');
const path = require('path');
const { DATA } = require('./adb');
const PNG = require('./png');

const DIR = path.join(DATA, 'images');
const safe = s => String(s).replace(/\.png$/i, '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
const fileOf = name => path.join(DIR, safe(name) + '.png');

// ---------- 저장소 ----------
function list() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter(f => f.endsWith('.png')).map(f => {
    const name = f.slice(0, -4), meta = readMeta(name), st = fs.statSync(path.join(DIR, f));
    return { name, w: meta.w, h: meta.h, srcW: meta.srcW, time: st.mtimeMs };
  }).sort((a, b) => b.time - a.time);
}
function readMeta(name) { try { return JSON.parse(fs.readFileSync(fileOf(name).replace(/\.png$/, '.json'), 'utf8')); } catch (_) { return {}; } }
// 화면(raw RGBA)에서 사각형을 잘라 저장
function saveCrop(name, shot, x, y, w, h) {
  x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y));
  w = Math.min(shot.w - x, Math.round(w)); h = Math.min(shot.h - y, Math.round(h));
  if (w < 4 || h < 4) throw new Error('너무 작게 잘랐습니다 (최소 4×4)');
  const out = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) shot.buf.copy(out, r * w * 4, shot.header + ((y + r) * shot.w + x) * 4, shot.header + ((y + r) * shot.w + x + w) * 4);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  // 무늬 없는 단색 그림은 화면 아무 데나 맞아 버리므로 거절
  const g = grayFromRgba(w, h, out).g; let m = 0; for (const v of g) m += v; m /= g.length;
  let sd = 0; for (const v of g) sd += (v - m) * (v - m); sd = Math.sqrt(sd / g.length);
  if (sd < 6) throw new Error('무늬가 거의 없는 단색 부분입니다. 버튼·아이콘·글자가 들어가게 다시 잘라 주세요');
  fs.mkdirSync(DIR, { recursive: true });
  const n = safe(name) || 'image';
  fs.writeFileSync(fileOf(n), PNG.encode(w, h, out));
  fs.writeFileSync(fileOf(n).replace(/\.png$/, '.json'), JSON.stringify({ w, h, srcW: Math.min(shot.w, shot.h), x, y }));
  cache.delete(n);
  return n;
}
function remove(name) { for (const f of [fileOf(name), fileOf(name).replace(/\.png$/, '.json')]) if (fs.existsSync(f)) fs.unlinkSync(f); cache.delete(safe(name)); }
function readPng(name) { const f = fileOf(name); if (!fs.existsSync(f)) throw new Error(`이미지 "${name}" 이(가) 없습니다. 화면 탭의 ✂ 이미지 잘라내기로 먼저 만드세요`); return fs.readFileSync(f); }

// ---------- 회색조 / 크기 ----------
function grayFromRaw(shot) {
  const g = new Float32Array(shot.w * shot.h), b = shot.buf, o = shot.header;
  for (let i = 0, j = o; i < g.length; i++, j += 4) g[i] = 0.299 * b[j] + 0.587 * b[j + 1] + 0.114 * b[j + 2];
  return { w: shot.w, h: shot.h, g };
}
function grayFromRgba(w, h, d) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { w, h, g };
}
// 평균으로 줄이기 (f 배)
function shrink(img, f) {
  if (f === 1) return img;
  const w = Math.floor(img.w / f), h = Math.floor(img.h / f), g = new Float32Array(w * h), ff = f * f;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let yy = 0; yy < f; yy++) { const row = (y * f + yy) * img.w + x * f; for (let xx = 0; xx < f; xx++) s += img.g[row + xx]; }
    g[y * w + x] = s / ff;
  }
  return { w, h, g };
}
// 임의 배율 (가장 가까운 이웃이 아니라 겹선형)
function resize(img, s) {
  if (Math.abs(s - 1) < 0.02) return img;
  const w = Math.max(2, Math.round(img.w * s)), h = Math.max(2, Math.round(img.h * s)), g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(img.w - 1.001, (x + 0.5) / s - 0.5), sy = Math.min(img.h - 1.001, (y + 0.5) / s - 0.5);
    const x0 = Math.max(0, Math.floor(sx)), y0 = Math.max(0, Math.floor(sy)), fx = Math.max(0, sx - x0), fy = Math.max(0, sy - y0);
    const i = y0 * img.w + x0;
    g[y * w + x] = img.g[i] * (1 - fx) * (1 - fy) + img.g[i + 1] * fx * (1 - fy) + img.g[i + img.w] * (1 - fx) * fy + img.g[i + img.w + 1] * fx * fy;
  }
  return { w, h, g };
}

// ---------- 정규화 상관계수 (NCC) ----------
function integrals(img) {
  const W = img.w + 1, s = new Float64Array(W * (img.h + 1)), s2 = new Float64Array(W * (img.h + 1));
  for (let y = 0; y < img.h; y++) {
    let r = 0, r2 = 0;
    for (let x = 0; x < img.w; x++) { const v = img.g[y * img.w + x]; r += v; r2 += v * v; s[(y + 1) * W + x + 1] = s[y * W + x + 1] + r; s2[(y + 1) * W + x + 1] = s2[y * W + x + 1] + r2; }
  }
  return { W, s, s2 };
}
function prepT(t) {
  let m = 0; for (let i = 0; i < t.g.length; i++) m += t.g[i]; m /= t.g.length;
  const z = new Float32Array(t.g.length); let n = 0;
  for (let i = 0; i < z.length; i++) { z[i] = t.g[i] - m; n += z[i] * z[i]; }
  return { w: t.w, h: t.h, z, norm: Math.sqrt(n), flat: n < 1e-3 * t.g.length };
}
function nccAt(img, I, T, x, y) {
  const { W, s, s2 } = I, N = T.w * T.h;
  const a = y * W + x, b = a + T.w, c = (y + T.h) * W + x, d = c + T.w;
  const sum = s[d] - s[b] - s[c] + s[a], sq = s2[d] - s2[b] - s2[c] + s2[a];
  const varI = sq - sum * sum / N;
  if (T.flat) { // 무늬 없는 단색 그림: 평균 밝기 차이로 판단
    const mi = sum / N, mt = T.mean;
    return varI / N < 30 ? 1 - Math.min(1, Math.abs(mi - mt) / 40) : 0;
  }
  if (varI < 1e-6) return 0;
  let num = 0;
  for (let ty = 0; ty < T.h; ty++) { const ro = (y + ty) * img.w + x, to = ty * T.w; for (let tx = 0; tx < T.w; tx++) num += img.g[ro + tx] * T.z[to + tx]; }
  return num / (Math.sqrt(varI) * T.norm);
}

const cache = new Map(); // name -> gray template
function template(name) {
  const n = safe(name);
  if (!cache.has(n)) { const p = PNG.decode(readPng(n)); cache.set(n, { gray: grayFromRgba(p.w, p.h, p.data), meta: readMeta(n) }); }
  return cache.get(n);
}

// shot: Device.screenshotRaw() 결과. 반환 { x, y (중심), box, score } 또는 null
function find(shot, name, threshold = 0.8, scrGray) {
  const tpl = template(name);
  const scr = scrGray || grayFromRaw(shot);
  // 다른 해상도 휴대폰이면 짧은 변 비율로 그림 크기를 맞춤
  const s = tpl.meta.srcW ? Math.min(scr.w, scr.h) / tpl.meta.srcW : 1;
  const tFull = resize(tpl.gray, s);
  if (tFull.w > scr.w || tFull.h > scr.h) return null;
  const f = Math.max(1, Math.min(8, Math.ceil(Math.sqrt(tFull.w * tFull.h / 400))));
  // 1) 줄인 화면에서 후보 찾기
  const sc = shrink(scr, f), tc = prepT(shrink(tFull, f));
  tc.mean = tc.flat ? tpl.gray.g.reduce((a, b) => a + b, 0) / tpl.gray.g.length : 0;
  const Ic = integrals(sc), cands = [];
  const minC = Math.max(0.3, threshold - 0.25);
  for (let y = 0; y <= sc.h - tc.h; y++) for (let x = 0; x <= sc.w - tc.w; x++) {
    const v = nccAt(sc, Ic, tc, x, y);
    if (v < minC) continue;
    // 가까운 후보는 더 높은 것만 남김
    let merged = false;
    for (const c of cands) if (Math.abs(c.x - x) < tc.w / 2 && Math.abs(c.y - y) < tc.h / 2) { if (v > c.v) { c.x = x; c.y = y; c.v = v; } merged = true; break; }
    if (!merged) { cands.push({ x, y, v }); if (cands.length > 40) { cands.sort((a, b) => b.v - a.v); cands.length = 20; } }
  }
  cands.sort((a, b) => b.v - a.v);
  // 2) 원래 크기에서 후보 주변 정밀 탐색
  const tf = prepT(tFull); tf.mean = tc.mean;
  const If = integrals(scr), r = f + 1;
  let best = null;
  for (const c of cands.slice(0, 6)) {
    for (let y = Math.max(0, c.y * f - r); y <= Math.min(scr.h - tf.h, c.y * f + r); y++)
      for (let x = Math.max(0, c.x * f - r); x <= Math.min(scr.w - tf.w, c.x * f + r); x++) {
        const v = nccAt(scr, If, tf, x, y);
        if (!best || v > best.v) best = { x, y, v };
      }
  }
  if (!best || best.v < threshold) return best ? { found: false, score: +best.v.toFixed(3) } : null;
  return { found: true, x: best.x + Math.round(tf.w / 2), y: best.y + Math.round(tf.h / 2), box: { x: best.x, y: best.y, w: tf.w, h: tf.h }, score: +best.v.toFixed(3) };
}

module.exports = { DIR, list, saveCrop, remove, readPng, find, grayFromRaw, fileOf };
