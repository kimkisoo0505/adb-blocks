// 휴대폰 크롬 원격 제어 (Chrome DevTools Protocol over ADB)
// adb forward tcp:N localabstract:chrome_devtools_remote 로 크롬 디버깅 소켓에 연결해
// 페이지를 열고, 요소 글자·링크·표를 읽고, 클릭·입력·스크롤합니다.
'use strict';
const fs = require('fs');
const path = require('path');
const { Device, DATA } = require('./adb');
const H = require('./human');

const CHROME = 'com.android.chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sessions = new Map(); // serial -> MobileChrome

// 페이지 안에서 실행되는 도우미 (window.__ab). 선택자 문법: "css" 또는 "css@속성" (예: a@href, img@src)
const HELPER = `(() => {
  if (window.__ab) return true;
  const vis = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const txt = el => (el.innerText ?? el.textContent ?? '').replace(/\\s+/g, ' ').trim();
  const pick = (el, attr) => {
    if (!el) return '';
    if (!attr || attr === 'text') return txt(el);
    if (attr === 'html') return el.innerHTML;
    if (attr in el && typeof el[attr] !== 'function' && typeof el[attr] !== 'object') return String(el[attr]); // href/src 는 절대 주소
    return el.getAttribute(attr) ?? '';
  };
  const split = s => { s = String(s || '').trim(); const i = s.lastIndexOf('@'); return i >= 0 && !/[\\]'"]/.test(s.slice(i)) ? [s.slice(0, i).trim(), s.slice(i + 1).trim()] : [s, '']; };
  const all = (css, root) => css ? [...(root || document).querySelectorAll(css)] : [document.body];
  window.__ab = {
    get(sel) { const [c, a] = split(sel); return pick(all(c)[0], a); },
    list(sel) { const [c, a] = split(sel); return all(c).map(e => pick(e, a)).filter(v => v !== ''); },
    count(css) { return css ? document.querySelectorAll(css).length : 0; },
    rows(item, fields) {
      const fs = String(fields || '').split('|').map(s => s.trim()).filter(Boolean).map(split);
      return all(item).map(el => fs.length ? fs.map(([c, a]) => pick(c ? el.querySelector(c) : el, a)) : [txt(el)]);
    },
    table(css) {
      const t = all(css || 'table')[0]; if (!t) return [];
      return [...t.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('th,td')].map(txt)).filter(r => r.length);
    },
    click(css) { const el = all(css)[0]; if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; },
    findText(t) {
      t = String(t).trim();
      const cand = [...document.querySelectorAll('a,button,[role=button],input[type=submit],input[type=button],label,summary,li,span,div')].filter(vis);
      return cand.find(e => txt(e) === t || e.value === t) || cand.find(e => txt(e).includes(t) && e.children.length < 3) || null;
    },
    clickText(t) { const el = this.findText(t); if (!el) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; },
    // 사람처럼 모드: 요소 위치 (화면 기준 CSS px)
    box(el) { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; },
    rect(css) { return this.box(all(css).find(vis) || all(css)[0]); },
    rectText(t) { return this.box(this.findText(t)); },
    focusEnd(css) { const el = all(css)[0]; if (!el) return false; el.focus(); try { el.select(); } catch (_) {} return true; },
    type(css, v, enter) {
      const el = all(css)[0]; if (!el) return false;
      el.focus();
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const set = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      set ? set.call(el, v) : (el.value = v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      if (enter) {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
        if (el.form) (el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit());
      }
      return true;
    },
    scroll(dir, px) {
      const h = innerHeight;
      if (dir === 'bottom') scrollTo(0, document.documentElement.scrollHeight);
      else if (dir === 'top') scrollTo(0, 0);
      else scrollBy(0, (dir === 'up' ? -1 : 1) * (Number(px) || h * 0.8));
      return Math.round(scrollY);
    },
    atBottom() { return innerHeight + scrollY >= document.documentElement.scrollHeight - 4; },
    has(t) { return document.body ? document.body.innerText.toLowerCase().includes(String(t).toLowerCase()) : false; },
    // 결과 인식: 페이지 구조를 분석해 반복되는 목록 후보를 찾아 줍니다.
    analyze() {
      const cls = el => [...el.classList].filter(c => /^[a-zA-Z_][\\w-]*$/.test(c) && !/^(active|on|selected|show|hidden|is-|js-)/.test(c));
      const sig = el => el.tagName.toLowerCase() + (cls(el)[0] ? '.' + cls(el)[0] : '');
      const groups = new Map();
      for (const el of document.querySelectorAll('body *')) {
        const p = el.parentElement; if (!p || !vis(el)) continue;
        const s = sig(el); if (/^(script|style|br|svg|path|i|b|span)$/.test(s)) continue;
        const key = sig(p) + ' > ' + s;
        const g = groups.get(key) || { sel: (cls(p)[0] ? sig(p) + ' > ' : '') + s, n: 0, chars: 0, links: 0, sample: [] };
        const t = txt(el); if (t.length < 2) continue;
        g.n++; g.chars += Math.min(t.length, 200); if (el.querySelector('a') || el.tagName === 'A') g.links++;
        if (g.sample.length < 3) g.sample.push(t.slice(0, 80));
        groups.set(key, g);
      }
      const lists = [...groups.values()].filter(g => g.n >= 3)
        .map(g => ({ selector: g.sel, count: document.querySelectorAll(g.sel).length, links: g.links, sample: g.sample, score: g.n * Math.log(2 + g.chars / g.n) + g.links }))
        .filter(g => g.count >= 3).sort((a, b) => b.score - a.score).slice(0, 8).map(({ score, ...g }) => g);
      const heads = [...document.querySelectorAll('h1,h2,h3')].filter(vis).slice(0, 10).map(h => h.tagName + ' ' + txt(h).slice(0, 80));
      return {
        title: document.title, url: location.href, lang: document.documentElement.lang,
        description: document.querySelector('meta[name=description],meta[property="og:description"]')?.content || '',
        headings: heads, links: document.links.length, images: document.images.length,
        tables: document.querySelectorAll('table').length, forms: document.forms.length,
        inputs: [...document.querySelectorAll('input:not([type=hidden]),textarea,select')].filter(vis).slice(0, 8)
          .map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.name ? '[name="' + e.name + '"]' : '') + (e.placeholder ? ' (' + e.placeholder + ')' : '')),
        lists, textLength: (document.body?.innerText || '').length,
      };
    },
  };
  return true;
})()`;

class MobileChrome {
  constructor(serial) {
    this.serial = serial;
    this.dev = new Device(serial);
    this.port = 0;
    this.ws = null;
    this.tabId = null;
    this.msgId = 0;
    this.pending = new Map();
    this.human = null; // 사람처럼 모드 설정 (human.js settings)
  }

  async forward() {
    if (this.port) return this.port;
    const out = String(await this.dev.adb(['forward', 'tcp:0', 'localabstract:chrome_devtools_remote']));
    const p = parseInt(out.trim(), 10);
    if (!p) throw new Error('크롬 디버깅 포트를 열지 못했습니다: ' + out.trim());
    this.port = p;
    return p;
  }

  async http(pathname, method = 'GET') {
    const port = await this.forward();
    const r = await fetch(`http://127.0.0.1:${port}${pathname}`, { method });
    const t = await r.text();
    try { return JSON.parse(t); } catch { return t; }
  }

  // 크롬이 켜져 있고 디버깅 소켓이 열릴 때까지
  async ensure() {
    for (let i = 0; i < 2; i++) {
      try { await this.http('/json/version'); return; } catch (_) {
        this.port = 0;
        if (i === 0) {
          await this.dev.shell(`monkey -p ${CHROME} -c android.intent.category.LAUNCHER 1`, { ignoreError: true });
          for (let k = 0; k < 20; k++) { await sleep(500); try { await this.forward(); await this.http('/json/version'); return; } catch (_) { this.port = 0; } }
        }
      }
    }
    throw new Error('휴대폰 크롬에 연결하지 못했습니다. 크롬이 설치되어 있는지 확인하세요.');
  }

  async pages() {
    await this.ensure();
    const list = await this.http('/json/list');
    return Array.isArray(list) ? list.filter(t => t.type === 'page') : [];
  }

  close() {
    if (this.ws) { try { this.ws.close(); } catch (_) {} }
    this.ws = null; this.tabId = null;
    for (const [, p] of this.pending) p.reject(new Error('연결 끊김'));
    this.pending.clear();
  }

  async attach(page) {
    if (this.ws && this.tabId === page.id && this.ws.readyState === 1) return;
    this.close();
    const url = page.webSocketDebuggerUrl || `ws://127.0.0.1:${this.port}/devtools/page/${page.id}`;
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('탭에 연결하지 못했습니다 (다른 DevTools 가 연결 중일 수 있습니다)')); setTimeout(() => rej(new Error('탭 연결 시간 초과')), 8000); });
    ws.onmessage = m => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      }
    };
    ws.onclose = () => { if (this.ws === ws) this.close(); };
    this.ws = ws; this.tabId = page.id;
  }

  send(method, params = {}, timeout = 30000) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) return reject(new Error('탭 연결이 없습니다'));
      const id = ++this.msgId;
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ' 시간 초과')); }, timeout);
      this.pending.set(id, { resolve: v => { clearTimeout(t); resolve(v); }, reject: e => { clearTimeout(t); reject(e); } });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  // 현재 화면에 보이는 탭에 연결
  async active() {
    const list = await this.pages();
    if (!list.length) { await this.http('/json/new?about:blank', 'PUT'); return this.active(); }
    if (this.ws && this.ws.readyState === 1 && list.some(p => p.id === this.tabId)) {
      try { if ((await this.rawEval('document.visibilityState')) === 'visible') return; } catch (_) {}
    }
    for (const p of list) {
      try { await this.attach(p); if ((await this.rawEval('document.visibilityState')) === 'visible') return; } catch (_) {}
    }
    await this.attach(list[0]);
  }

  async rawEval(expr, timeout) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, timeout);
    if (r.exceptionDetails) throw new Error('페이지 스크립트 오류: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result ? r.result.value : undefined;
  }

  async eval(expr, timeout) {
    await this.active();
    await this.rawEval(HELPER);
    return this.rawEval(expr, timeout);
  }

  call(fn, ...args) { return this.eval(`window.__ab.${fn}(${args.map(a => JSON.stringify(a ?? '')).join(',')})`); }

  async waitLoad(sec = 20) {
    const end = Date.now() + sec * 1000;
    await sleep(400);
    while (Date.now() < end) {
      try { if ((await this.rawEval('document.readyState', 3000)) === 'complete') return true; } catch (_) { await this.active().catch(() => {}); }
      await sleep(300);
    }
    return false;
  }

  async open(url, newTab) {
    url = String(url).trim();
    if (!/^[a-z]+:/i.test(url)) url = 'https://' + url;
    await this.ensure();
    // 크롬을 앞으로 가져오기
    const fg = await this.dev.foregroundApp().catch(() => ({}));
    if (fg.pkg !== CHROME) { await this.dev.shell(`monkey -p ${CHROME} -c android.intent.category.LAUNCHER 1`, { ignoreError: true }); await sleep(1200); }
    if (newTab) {
      await this.http('/json/new?' + encodeURI(url), 'PUT');
      await sleep(800);
      this.close();
      await this.active();
    } else {
      await this.active();
      await this.send('Page.navigate', { url });
    }
    return this.waitLoad();
  }

  async waitFor(css, sec = 10) {
    const end = Date.now() + Number(sec) * 1000;
    while (Date.now() < end) {
      try { if ((await this.call('count', css)) > 0) return true; } catch (_) {}
      await sleep(400);
    }
    return false;
  }

  // ---------- 사람처럼 모드 ----------
  get isHuman() { return !!(this.human && this.human.on); }
  async pause(scale = 1) { const ms = H.delayMs(this.human, scale); if (ms) await sleep(ms); }

  // 실제 터치 이벤트 (화면 CSS px 좌표). 누르는 시간도 랜덤
  async touchTap(x, y) {
    const pt = { x, y, radiusX: H.rand(4, 9), radiusY: H.rand(4, 9), force: H.rand(0.3, 0.8), id: 1 };
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
    await sleep(H.randInt(45, 140));
    if (Math.random() < 0.3) { // 손가락이 살짝 미끄러짐
      await this.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...pt, x: x + H.randInt(-1, 1), y: y + H.randInt(-1, 1) }] });
      await sleep(H.randInt(10, 30));
    }
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  // 손가락으로 끌어서 스크롤 (휘어진 경로, 랜덤 거리·속도)
  async touchDrag(x1, y1, x2, y2, ms) {
    const steps = Math.max(6, Math.round(ms / 16));
    const pts = H.swipePath(x1, y1, x2, y2, steps);
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1, id: 1 }] });
    for (const p of pts) { await sleep(ms / steps); await this.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y, id: 1 }] }); }
    await sleep(H.randInt(20, 60));
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  async viewport() { return this.eval('({ vw: innerWidth, vh: innerHeight })'); }

  async humanScroll(dir = 'down', px = 0) {
    await this.active();
    const { vw, vh } = await this.viewport();
    if (dir === 'top' || dir === 'bottom') { // 여러 번 쓸기
      for (let i = 0; i < 30; i++) {
        const before = await this.eval('scrollY');
        await this.humanScroll(dir === 'top' ? 'up' : 'down', vh * H.rand(0.8, 1.2));
        if (Math.abs((await this.eval('scrollY')) - before) < 5) break;
      }
      return;
    }
    const dist = Math.min(vh * 0.7, Number(px) || vh * H.rand(0.35, 0.65));
    const x = vw * H.rand(0.35, 0.7);
    const yMid = vh * H.rand(0.45, 0.6);
    const [y1, y2] = dir === 'up' ? [yMid - dist / 2, yMid + dist / 2] : [yMid + dist / 2, yMid - dist / 2];
    await this.touchDrag(Math.round(x), Math.round(y1), Math.round(x + H.gauss(0, vw * 0.03)), Math.round(y2), H.randInt(180, 420));
    await sleep(H.randInt(350, 800)); // 관성 스크롤이 멈출 때까지
  }

  // 요소가 화면에 보일 때까지 손가락으로 스크롤
  async bringIntoView(getRect) {
    for (let i = 0; i < 25; i++) {
      const r = await getRect();
      if (!r) return null;
      if (r.y >= r.vh * 0.08 && r.y + Math.min(r.h, r.vh * 0.5) <= r.vh * 0.92) return r;
      const need = r.y < r.vh * 0.08 ? 'up' : 'down';
      const gap = need === 'down' ? r.y - r.vh * 0.5 : r.vh * 0.5 - r.y;
      await this.humanScroll(need, Math.min(r.vh * 0.65, Math.max(r.vh * 0.2, gap * H.rand(0.8, 1.05))));
    }
    return getRect();
  }

  async humanClickRect(getRect) {
    await this.pause(0.6);
    const r = await this.bringIntoView(getRect);
    if (!r || r.w <= 0 || r.h <= 0) return false;
    if (Math.random() < 0.35) await sleep(H.randInt(150, 600)); // 누르기 전 머뭇거림
    const p = H.pointIn(r);
    await this.touchTap(p.x, p.y);
    await sleep(H.randInt(200, 500));
    return true;
  }
  humanClick(css) { return this.humanClickRect(() => this.call('rect', css)); }
  humanClickText(t) { return this.humanClickRect(() => this.call('rectText', t)); }

  // 한 글자씩 랜덤 간격으로 입력, 가끔 멈칫
  async humanType(css, text, enter) {
    const h = this.human || H.settings();
    const ok = await this.humanClick(css);
    if (!ok) return false;
    await this.call('focusEnd', css);
    await sleep(H.randInt(200, 500));
    for (const ch of String(text)) {
      await this.send('Input.insertText', { text: ch });
      let ms = H.rand(h.typeMin, h.typeMax);
      if (ch === ' ') ms *= H.rand(1.2, 1.8);
      if (Math.random() < 0.05) ms += H.rand(300, 900);
      await sleep(ms);
    }
    if (enter) {
      await sleep(H.randInt(250, 700));
      const k = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
      await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
      await this.send('Input.dispatchKeyEvent', { type: 'char', text: '\r', ...k });
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
      await this.waitLoad(15);
    }
    return true;
  }

  // 페이지를 연 뒤 읽는 척: 랜덤 시간 동안 머물며 가끔 조금씩 스크롤
  async humanRead() {
    const h = this.human; if (!h || !h.on) return;
    const end = Date.now() + H.rand(h.readMin, h.readMax) * 1000;
    while (Date.now() < end) {
      await sleep(H.randInt(500, 1400));
      if (Date.now() < end && Math.random() < 0.3) await this.humanScroll(Math.random() < 0.85 ? 'down' : 'up', (await this.viewport()).vh * H.rand(0.1, 0.25));
    }
  }

  async back() { await this.eval('history.back()'); await sleep(300); return this.waitLoad(); }
  async reload() { await this.active(); await this.send('Page.reload'); return this.waitLoad(); }
  async info() { return this.eval('({ title: document.title, url: location.href })'); }

  async screenshotPng(full) {
    await this.active();
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full }, 60000);
    return Buffer.from(r.data, 'base64');
  }
}

function chrome(serial) {
  const k = serial || '';
  if (!sessions.has(k)) sessions.set(k, new MobileChrome(serial));
  return sessions.get(k);
}

// ---------- 결과 저장 ----------
const RESULTS = () => path.join(DATA, 'crawl');
function resultPath(file, ext) {
  let f = String(file || '').trim() || 'result';
  if (ext && !path.extname(f)) f += ext;
  const p = path.isAbsolute(f) ? f : path.join(RESULTS(), f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  return p;
}
const csvCell = v => { v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const toRows = data => (Array.isArray(data) ? data : [data]).map(r => (Array.isArray(r) ? r : r && typeof r === 'object' ? Object.values(r) : [r]));

// 엑셀에서 한글이 깨지지 않도록 처음 쓸 때 BOM 을 붙입니다.
function saveCsv(file, data, opts = {}) {
  const p = resultPath(file, '.csv');
  const rows = toRows(data);
  const exists = fs.existsSync(p) && fs.statSync(p).size > 0;
  let body = rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  if (opts.header && (!opts.append || !exists)) body = toRows([opts.header])[0].map(csvCell).join(',') + (body ? '\r\n' + body : '');
  if (opts.append && exists) fs.appendFileSync(p, (body ? '\r\n' + body : ''), 'utf8');
  else fs.writeFileSync(p, '\ufeff' + body, 'utf8');
  return p;
}
function saveJson(file, data) {
  const p = resultPath(file, '.json');
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
  return p;
}
function listResults() {
  const dir = RESULTS();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => fs.statSync(path.join(dir, f)).isFile())
    .map(f => { const s = fs.statSync(path.join(dir, f)); return { name: f, size: s.size, time: s.mtimeMs }; })
    .sort((a, b) => b.time - a.time);
}

module.exports = { chrome, saveCsv, saveJson, listResults, RESULTS, resultPath };
