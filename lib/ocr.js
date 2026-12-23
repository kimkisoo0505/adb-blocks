// 글자 인식(OCR): Windows 내장 OCR 을 쓰는 PowerShell 작업자를 하나 띄워 두고 재사용합니다.
// 화면 요소(uiautomator)로 못 읽는 게임·이미지·웹 캔버스 속 글자도 읽을 수 있습니다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

let worker = null, ready = null, seq = 0, langs = [];
const pending = new Map();

function start() {
  if (worker) return ready;
  if (process.platform !== 'win32') return (ready = Promise.reject(new Error('글자 인식은 윈도우에서만 됩니다')));
  // asar 를 쓰지 않으므로 lib/ocr.ps1 을 그대로 실행할 수 있음
  const script = path.join(__dirname, 'ocr.ps1');
  worker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
  let buf = '';
  ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('글자 인식 엔진을 시작하지 못했습니다')), 20000);
    worker.stdout.on('data', c => {
      buf += c.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        let msg; try { msg = JSON.parse(line.replace(/^\uFEFF/, '')); } catch (_) { continue; }
        if (msg.ready) { clearTimeout(timer); langs = msg.langs || []; resolve(langs); continue; }
        const p = pending.get(msg.id);
        if (p) { pending.delete(msg.id); msg.error ? p.reject(new Error('글자 인식 실패: ' + msg.error)) : p.resolve(msg); }
      }
    });
    worker.stderr.on('data', () => {});
    worker.on('exit', () => {
      clearTimeout(timer);
      for (const [, p] of pending) p.reject(new Error('글자 인식 엔진이 종료되었습니다'));
      pending.clear(); worker = null; ready = null;
      reject(new Error('글자 인식 엔진이 종료되었습니다'));
    });
  });
  ready.catch(() => {});
  return ready;
}

function pickLang(lang) {
  if (lang && langs.some(l => l.toLowerCase().startsWith(lang.toLowerCase()))) return lang;
  return langs.find(l => /^ko/i.test(l)) || langs[0] || '';
}

// 이미지 파일 → { w, h, lines: [{ text, words: [{t,x,y,w,h}] }] }
async function recognizeFile(file, lang) {
  await start();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { pending.delete(id); reject(new Error('글자 인식 시간 초과')); }, 30000);
    pending.set(id, { resolve: v => { clearTimeout(t); resolve(normalize(v)); }, reject: e => { clearTimeout(t); reject(e); } });
    worker.stdin.write(JSON.stringify({ id, path: path.resolve(file), lang: pickLang(lang) }) + '\n');
  });
}

async function recognizePng(png, lang) {
  const tmp = path.join(os.tmpdir(), `adbblocks_ocr_${process.pid}_${++seq}.png`);
  fs.writeFileSync(tmp, png);
  try { return await recognizeFile(tmp, lang); } finally { fs.rm(tmp, { force: true }, () => {}); }
}

function normalize(r) {
  const lines = (Array.isArray(r.lines) ? r.lines : r.lines ? [r.lines] : []).map(l => {
    const words = Array.isArray(l.words) ? l.words : l.words ? [l.words] : [];
    const x1 = Math.min(...words.map(w => w.x)), y1 = Math.min(...words.map(w => w.y));
    const x2 = Math.max(...words.map(w => w.x + w.w)), y2 = Math.max(...words.map(w => w.y + w.h));
    // 한국어는 Windows OCR 이 글자마다 띄어 쓰는 경우가 있어 붙여 쓴 버전도 함께
    return { text: l.text, compact: String(l.text).replace(/\s+/g, ''), words, box: words.length ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : null };
  });
  return { w: r.w, h: r.h, lines, text: lines.map(l => l.text).join('\n') };
}

// 영역(x,y,w,h) 안의 줄만 남기기
function inRegion(res, region) {
  if (!region || !(region.w > 0 && region.h > 0)) return res;
  const inside = b => b && b.x + b.w / 2 >= region.x && b.x + b.w / 2 <= region.x + region.w && b.y + b.h / 2 >= region.y && b.y + b.h / 2 <= region.y + region.h;
  const lines = res.lines.map(l => ({ ...l, words: l.words.filter(w => inside(w)) })).filter(l => l.words.length)
    .map(l => ({ ...l, text: l.words.map(w => w.t).join(' '), compact: l.words.map(w => w.t).join(''), box: boxOf(l.words) }));
  return { ...res, lines, text: lines.map(l => l.text).join('\n') };
}
function boxOf(words) {
  const x1 = Math.min(...words.map(w => w.x)), y1 = Math.min(...words.map(w => w.y));
  return { x: x1, y: y1, w: Math.max(...words.map(w => w.x + w.w)) - x1, h: Math.max(...words.map(w => w.y + w.h)) - y1 };
}

// 글자 찾기: 띄어쓰기·대소문자 무시. 찾으면 { text, x, y (가운데), box }
function find(res, query) {
  const q = String(query).replace(/\s+/g, '').toLowerCase();
  if (!q) return null;
  for (const l of res.lines) {
    if (!l.compact.toLowerCase().includes(q)) continue;
    // 찾는 글자에 해당하는 단어들만 골라 상자 계산
    let acc = '', startIdx = -1, picked = null;
    const ws = l.words;
    for (let i = 0; i < ws.length && !picked; i++) {
      acc = ''; startIdx = i;
      for (let j = i; j < ws.length; j++) {
        acc += ws[j].t.toLowerCase();
        if (acc.includes(q)) { picked = ws.slice(startIdx, j + 1); break; }
        if (!q.startsWith(acc) && !acc.includes(q.slice(0, acc.length)) && acc.length > q.length) break;
      }
    }
    const box = boxOf(picked || ws);
    return { text: l.text, x: Math.round(box.x + box.w / 2), y: Math.round(box.y + box.h / 2), box };
  }
  return null;
}

function languages() { return start().then(() => langs); }
function shutdown() { if (worker) try { worker.kill(); } catch (_) {} }
process.on('exit', shutdown); // 프로그램이 끝나면 작업자도 끔

module.exports = { recognizeFile, recognizePng, inRegion, find, languages, shutdown };
