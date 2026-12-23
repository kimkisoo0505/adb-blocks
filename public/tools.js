// 추가 기능 UI: 안드로이드 버전, 여러 기기 실행, 동작 기록, 이미지 잘라내기, 키보드 입력, 클립보드, 파일 탐색기, 예약, 메신저, 업데이트
'use strict';

const devName = s => { const d = (window.devList || []).find(x => x.serial === s); return d ? (d.model || s).replace(/_/g, ' ') : s || '기본'; };
const round1 = v => Math.round(v * 10) / 10;

// ---------- 로그 앞에 붙는 [이름 · 기기] ----------
function logLabel(ev) {
  if (!ev.run) return '';
  const many = runsNow.length > 1 || (window.devList || []).filter(d => d.state === 'device').length > 1;
  const sched = ev.runName && ev.runName !== '작업 공간' && ev.run.startsWith('sch:');
  if (!many && !sched) return '';
  const parts = [];
  if (sched) parts.push(ev.runName);
  if (many) parts.push(devName(ev.serial));
  return `<span class="tag">[${esc(parts.join(' · '))}]</span> `;
}

// ---------- 🤖 안드로이드 버전 ----------
let devSdk = 0;
async function updateDeviceSdk() {
  updateDeviceSdk.last = serial();
  devSdk = 0;
  if (serial()) { try { devSdk = (await api('/api/device-info?' + sq())).sdk || 0; } catch (_) {} }
  applyVersion();
}
function applyVersion() {
  const v = $('#androidVer').value, sdk = v === 'auto' ? devSdk : +v;
  Compat.applyCompat(workspace, sdk);
  const tag = $('#verTag');
  const nm = s => 'Android ' + (ANDROID_VER[s] || '?');
  if (!sdk) tag.textContent = '버전 모름';
  else if (v === 'auto') tag.textContent = nm(sdk);
  else tag.textContent = devSdk && devSdk !== sdk ? `⚠ 연결된 폰은 ${nm(devSdk)}` : nm(sdk) + ' 기준';
  tag.classList.toggle('warn', !!(v !== 'auto' && devSdk && devSdk !== sdk));
  tag.title = '이 버전에서 안 되는 블록은 흐리게, 제한이 있는 블록은 ⚠ — 누르면 버전별 지원 표';
}
function initVersion() {
  $('#androidVer').value = localStorage.getItem('adbblocks.ver') || 'auto';
  $('#androidVer').onchange = () => { localStorage.setItem('adbblocks.ver', $('#androidVer').value); applyVersion(); { const v = $('#androidVer'); toast(v.value === 'auto' ? '연결된 휴대폰 버전 기준으로 표시합니다' : v.options[v.selectedIndex].text + ' 기준: 안 되는 블록은 흐리게, 제한은 ⚠'); } };
  $('#verTag').onclick = () => showHelp('compat');
  applyVersion();
}

// ---------- 📱 여러 기기 ----------
async function pickDevices(ready) {
  if (!ready.length) return [];
  const saved = JSON.parse(localStorage.getItem('adbblocks.pick') || '[]');
  const v = await modal('어느 기기에서 실행할까요?', ready.map(d => `<label class="chk"><input type="checkbox" class="pickDev" value="${esc(d.serial)}" ${!saved.length || saved.includes(d.serial) ? 'checked' : ''}> ${esc(devName(d.serial))} <small class="hint">${esc(d.serial)}</small></label>`).join(''),
    [{ text: '취소' }, { text: '▶ 실행', cls: 'primary', value: 'ok' }]);
  if (v !== 'ok') return [];
  const list = [...document.querySelectorAll('.pickDev:checked')].map(x => x.value);
  localStorage.setItem('adbblocks.pick', JSON.stringify(list));
  return list;
}
function runsHtml(runs) {
  if (!runs.length) return '<p>지금 실행 중인 것이 없습니다.</p>';
  return `<table class="grid"><tr><th>이름</th><th>기기</th><th>시작</th><th>트리거</th><th></th></tr>${runs.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(devName(r.serial))}</td><td>${new Date(r.started).toLocaleTimeString()}</td><td>${r.triggers}</td><td><button class="danger stopRun" data-id="${esc(r.id)}">■ 중지</button></td></tr>`).join('')}</table>`;
}
$('#runState').onclick = async () => {
  const p = modal('▶ 실행 중인 목록', `<div id="runsBox">${runsHtml(runsNow)}</div><p class="hint">예약으로 돌고 있는 것도 여기에 나옵니다. 위의 ■ 중지는 모두 멈춥니다.</p>`, [{ text: '모두 중지', value: 'all', cls: 'danger' }, { text: '닫기' }]);
  const bind = () => document.querySelectorAll('.stopRun').forEach(b => b.onclick = () => api('/api/stop', { method: 'POST', body: { id: b.dataset.id } }));
  bind();
  window.onRunsChanged = runs => { const box = document.getElementById('runsBox'); if (box) { box.innerHTML = runsHtml(runs); bind(); } };
  if (await p === 'all') api('/api/stop', { method: 'POST' });
  window.onRunsChanged = null;
};

// ---------- ⏺ 동작 기록 (터치 → 블록) ----------
let macro = null;
function setMacroUi() {
  const b = $('#btnMacro');
  b.classList.toggle('on', !!macro);
  b.textContent = macro ? `⏹ 기록 끝내기 (${macro.steps.filter(s => s[0] !== 'act_wait').length})` : '⏺ 동작 기록';
}
$('#btnMacro').onclick = () => {
  if (!macro) {
    if (!serial()) return toast('기기를 먼저 연결하세요');
    if ($('#clickMode').value !== 'tap') $('#clickMode').value = 'tap';
    if (cropMode) setCrop(false);
    macro = { steps: [], last: 0, text: null };
    setMacroUi();
    toast('기록 중… 화면을 조작하세요. 다시 누르면 블록으로 만듭니다');
    focusKeyboard();
    return;
  }
  const m = macro; macro = null; setMacroUi();
  if (!m.steps.length) return toast('기록된 동작이 없습니다');
  const toState = ([type, values, fields]) => {
    const st = { type, fields: fields || {}, inputs: {} };
    for (const [k, v] of Object.entries(values || {})) st.inputs[k] = { shadow: typeof v === 'number' ? { type: 'math_number', fields: { NUM: v } } : { type: 'text', fields: { TEXT: v } } };
    return st;
  };
  let chain = null;
  for (let i = m.steps.length - 1; i >= 0; i--) { const st = toState(m.steps[i]); if (chain) st.next = { block: chain }; chain = st; }
  const hat = Blockly.serialization.blocks.append({ type: 'trg_start', inputs: { DO: { block: chain } } }, workspace);
  const vm = workspace.getMetricsManager().getViewMetrics(true);
  hat.moveTo(new Blockly.utils.Coordinate(vm.left + 40, vm.top + 40));
  hat.select();
  toast(`동작 ${m.steps.filter(s => s[0] !== 'act_wait').length}개를 블록으로 만들었습니다`);
};
function macroPush(step) {
  const now = Date.now();
  if (macro.steps.length) {
    const gap = (now - macro.last) / 1000;
    if (gap >= 0.3) macro.steps.push(['act_wait', { A0: round1(Math.min(gap, 60)) }]);
  }
  macro.steps.push(step);
  macro.last = now;
  setMacroUi();
}
// 화면 조작 하나를 기록 (app.js 에서 호출)
function macroRecord(b) {
  if (!macro) return;
  macro.text = null;
  if (b.type === 'tap') macroPush(b.hold > 500 ? ['act_longpress', { A0: b.x, A1: b.y, A2: b.hold }] : ['act_tap', { A0: b.x, A1: b.y }]);
  else if (b.type === 'swipe') macroPush(['act_swipe', { A0: b.x1, A1: b.y1, A2: b.x2, A3: b.y2, A4: b.ms }]);
  else if (b.type === 'key') {
    const named = ['HOME', 'BACK', 'APP_SWITCH', 'POWER', 'VOLUME_UP', 'VOLUME_DOWN', 'ENTER', 'DEL', 'TAB'];
    macroPush(named.includes(b.key) ? ['act_key', {}, { KEY: b.key }] : ['act_keycode', { A0: Number(KEYCODE[b.key] || b.key) || 0 }]);
  }
}
function macroText(t) {
  if (!macro) return;
  const last = macro.steps[macro.steps.length - 1];
  if (macro.text && last === macro.text) { last[1].A0 += t; macro.last = Date.now(); return; }
  macro.text = ['act_text', { A0: t }];
  macroPush(macro.text);
}

// ---------- ⌨ PC 키보드 → 휴대폰 ----------
const KEYCODE = { ENTER: 66, DEL: 67, TAB: 61, ESCAPE: 111, FORWARD_DEL: 112, DPAD_UP: 19, DPAD_DOWN: 20, DPAD_LEFT: 21, DPAD_RIGHT: 22, MOVE_HOME: 122, MOVE_END: 123, PAGE_UP: 92, PAGE_DOWN: 93 };
const sink = document.createElement('textarea');
sink.id = 'kbdSink'; sink.setAttribute('aria-label', '휴대폰 키보드 입력'); sink.autocomplete = 'off'; sink.spellcheck = false;
$('#screenWrap').appendChild(sink);
function focusKeyboard() { if (serial() && $('#modal').classList.contains('hidden')) sink.focus({ preventScroll: true }); }
let typeQueue = Promise.resolve(), pending = '', flushT = null;
function sendText(t) {
  if (!t) return;
  macroText(t);
  pending += t;
  clearTimeout(flushT);
  flushT = setTimeout(() => {
    const out = pending; pending = '';
    typeQueue = typeQueue.then(() => api('/api/type?' + sq(), { method: 'POST', body: { text: out } })).catch(e => toast('입력 실패: ' + e.message)).then(() => refreshScreen(500));
  }, 120);
}
function sendKey(key) {
  macroRecord({ type: 'key', key });
  // 앞서 친 글자가 먼저 들어가도록 순서 유지
  clearTimeout(flushT);
  const out = pending; pending = '';
  typeQueue = typeQueue.then(() => out && api('/api/type?' + sq(), { method: 'POST', body: { text: out } }))
    .then(() => api('/api/fast-input?' + sq(), { method: 'POST', body: { type: 'key', key: KEYCODE[key] !== undefined ? KEYCODE[key] : key } })).catch(() => {}).then(() => refreshScreen(400));
}
let composing = false;
sink.addEventListener('compositionstart', () => { composing = true; });
sink.addEventListener('compositionend', () => { composing = false; sendText(sink.value); sink.value = ''; });
sink.addEventListener('input', e => { if (composing || e.isComposing) return; sendText(sink.value); sink.value = ''; });
sink.addEventListener('keydown', async e => {
  if (e.isComposing || composing) return;
  const map = { Enter: 'ENTER', Backspace: 'DEL', Tab: 'TAB', Escape: 'BACK', Delete: 'FORWARD_DEL', ArrowUp: 'DPAD_UP', ArrowDown: 'DPAD_DOWN', ArrowLeft: 'DPAD_LEFT', ArrowRight: 'DPAD_RIGHT', Home: 'MOVE_HOME', End: 'MOVE_END', PageUp: 'PAGE_UP', PageDown: 'PAGE_DOWN' };
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
    e.preventDefault();
    try { const t = await navigator.clipboard.readText(); if (t) { sendText(t); toast('PC 클립보드 글자를 입력했습니다'); } } catch (_) { toast('PC 클립보드를 읽지 못했습니다'); }
    return;
  }
  if (map[e.key] && !e.ctrlKey && !e.altKey) { e.preventDefault(); sendKey(map[e.key]); }
});
sink.addEventListener('focus', () => $('#screenWrap').classList.add('kbd'));
sink.addEventListener('blur', () => $('#screenWrap').classList.remove('kbd'));
$('#screenWrap').addEventListener('focus', () => sink.focus({ preventScroll: true }));
// 마우스 휠 → 위아래 스크롤
let wheelAt = 0;
$('#screenWrap').addEventListener('wheel', e => {
  if (!serial() || !screenReady() || cropMode) return;
  e.preventDefault();
  if (Date.now() - wheelAt < 280) return;
  wheelAt = Date.now();
  const p = imgCoords(e), dy = e.deltaY > 0 ? -1 : 1, H = live.running ? (live.devH || 2000) : $('#screen').naturalHeight || 2000;
  const d = Math.round(H * 0.22) * dy;
  const body = { type: 'swipe', x1: p.x, y1: p.y, x2: p.x, y2: Math.max(5, Math.min(H - 5, p.y + d)), ms: 160 };
  macroRecord(body);
  api('/api/fast-input?' + sq(), { method: 'POST', body }).then(() => refreshScreen(500));
}, { passive: false });

// ---------- ✂ 이미지 잘라내기 ----------
let cropMode = false, cropStartPx = null;
const cropBox = document.createElement('div'); cropBox.className = 'cropBox'; $('#screenWrap').appendChild(cropBox);
function setCrop(on) {
  cropMode = on;
  $('#btnCrop').classList.toggle('on', on);
  $('#btnCrop').textContent = on ? '✂ 끌어서 잘라내세요 (취소)' : '✂ 이미지 잘라내기';
  $('#screenWrap').classList.toggle('cropping', on);
  cropBox.style.display = 'none';
  if (on) $('#inspect').innerHTML = '✂ 휴대폰 화면에서 찾고 싶은 <b>버튼·아이콘을 마우스로 끌어 사각형</b>을 그리세요. 테두리 안쪽만 작게 자르면 더 잘 찾습니다.';
}
$('#btnCrop').onclick = () => { if (!serial()) return toast('기기를 먼저 연결하세요'); if (macro) return toast('동작 기록을 먼저 끝내세요'); setCrop(!cropMode); };
function cropBegin(p) { cropStartPx = p; Object.assign(cropBox.style, { display: 'block', left: p.px + 'px', top: p.py + 'px', width: '0px', height: '0px' }); }
function cropMove(p) {
  if (!cropStartPx) return;
  Object.assign(cropBox.style, { left: Math.min(p.px, cropStartPx.px) + 'px', top: Math.min(p.py, cropStartPx.py) + 'px', width: Math.abs(p.px - cropStartPx.px) + 'px', height: Math.abs(p.py - cropStartPx.py) + 'px' });
}
async function cropEnd(a, b) {
  cropMove(b);
  const r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
  if (r.w < 8 || r.h < 8) { cropBox.style.display = 'none'; return toast('조금 더 크게 끌어 주세요'); }
  const n = (await api('/api/images').catch(() => ({ list: [] }))).list.length + 1;
  const ok = await modal('✂ 이미지 저장', `<p>이 그림의 이름 (블록에서 씁니다)</p><input id="imgName" style="width:100%" value="버튼${n}"><p class="hint">크기 ${r.w}×${r.h} · 위치 (${r.x}, ${r.y}) — 지금 화면에서 새로 찍어서 자릅니다</p>`, [{ text: '취소' }, { text: '저장', cls: 'primary', value: true }]);
  const name = ok && $('#imgName').value.trim();
  setCrop(false);
  if (!name) return;
  try {
    const res = await api('/api/images/crop?' + sq(), { method: 'POST', body: { name, ...r } });
    imageSaved(res);
  } catch (e) { toast('저장 실패: ' + e.message); }
}
function imageSaved(res) {
  const t = res.test || {};
  $('#inspect').innerHTML = `<b>🖼 저장됨: ${esc(res.name)}</b> ${t.found ? `(시험: 일치도 ${Math.round(t.score * 100)}%)` : '<span class="err">시험 찾기 실패 — 무늬가 없는 부분일 수 있어요</span>'}\n` +
    `<img class="imgThumb" src="/api/images/${encodeURIComponent(res.name)}?t=${Date.now()}">\n` +
    `<button id="imgAddTap">+ 찾아 누르기 블록</button><button id="imgAddFind">+ 보이는가 블록</button><button id="imgAddTrg">+ 보이면 실행 트리거</button>`;
  $('#imgAddTap').onclick = () => addBlock('img_tap', { A0: res.name });
  $('#imgAddFind').onclick = () => addBlock('img_find', { A0: res.name });
  $('#imgAddTrg').onclick = () => addBlock('trg_image', {}, { NAME: res.name });
  toast('이미지를 저장했습니다. 아래 버튼으로 블록을 만드세요');
}
function showFound(r) {
  const el = live.running ? $('#live') : $('#screen');
  const W = live.running ? live.devW || el.width : el.naturalWidth;
  let Wd = W; if (live.running && (el.width > el.height) !== ((live.devW || 1) > (live.devH || 0))) Wd = live.devH;
  const s = el.getBoundingClientRect().width / Wd;
  const b = document.createElement('div'); b.className = 'ocrBox found';
  Object.assign(b.style, { left: el.offsetLeft + r.box.x * s + 'px', top: el.offsetTop + r.box.y * s + 'px', width: r.box.w * s + 'px', height: r.box.h * s + 'px' });
  $('#screenWrap').appendChild(b); setTimeout(() => b.remove(), 2500);
}
$('#btnImages').onclick = async () => {
  const r = await api('/api/images');
  const html = r.list.length ? `<div class="imgGrid">${r.list.map(i => `<div class="imgCard" data-n="${esc(i.name)}"><img src="/api/images/${encodeURIComponent(i.name)}"><b>${esc(i.name)}</b><small>${i.w}×${i.h}</small>
      <div><button data-a="test" title="지금 화면에서 찾아보기">🔍 찾기</button><button data-a="tap" title="찾아 누르기 블록">＋ 블록</button><button data-a="del" title="삭제">🗑</button></div></div>`).join('')}</div>`
    : '<p>아직 없습니다. 화면 탭의 <b>✂ 이미지 잘라내기</b>로 만드세요.</p>';
  const p = modal('🖼 저장한 이미지', html + `<p class="hint">${esc(r.dir)}</p>`, [{ text: '폴더 열기', value: 'open' }, { text: '닫기' }]);
  document.querySelectorAll('.imgCard button').forEach(b => b.onclick = async () => {
    const card = b.closest('.imgCard'), n = card.dataset.n;
    if (b.dataset.a === 'tap') { addBlock('img_tap', { A0: n }); $('#modal').classList.add('hidden'); }
    if (b.dataset.a === 'del') { if (confirm(n + ' 을(를) 지울까요?')) { await api('/api/images/' + encodeURIComponent(n), { method: 'DELETE' }); card.remove(); } }
    if (b.dataset.a === 'test') {
      b.textContent = '…';
      try {
        const f = await api(`/api/images/find?${sq()}&name=${encodeURIComponent(n)}`);
        b.textContent = f.found ? `✅ ${Math.round(f.score * 100)}%` : `❌ ${f.score ? Math.round(f.score * 100) + '%' : '없음'}`;
        b.title = `${f.ms}ms` + (f.found ? ` · x ${f.x}, y ${f.y}` : '');
        if (f.found) showFound(f);
      } catch (e) { b.textContent = '오류'; toast(e.message); }
    }
  });
  if (await p === 'open') api('/api/images/open-folder', { method: 'POST' });
};

// ---------- 📋 클립보드 ----------
$('#btnClip').onclick = async () => {
  if (!serial()) return toast('기기를 먼저 연결하세요');
  const p = modal('📋 휴대폰 클립보드', `<textarea id="clipText" rows="6" style="width:100%" placeholder="불러오는 중…"></textarea>
    <div class="row"><button id="clipGet">⬇ 휴대폰에서 가져오기</button><button id="clipSet">⬆ 휴대폰으로 보내기</button><button id="clipCopy">PC 에 복사</button><button id="clipType">⌨ 입력칸에 입력</button></div>
    <p class="hint">휴대폰에서 복사한 글자를 PC 로 가져오거나, 여기 적은 글자를 휴대폰 클립보드에 넣습니다. 한글 가능.</p>`);
  const get = async () => { try { $('#clipText').value = (await api('/api/clip?' + sq())).text; } catch (e) { $('#clipText').value = ''; $('#clipText').placeholder = '읽지 못했습니다: ' + e.message; } };
  $('#clipGet').onclick = get;
  $('#clipSet').onclick = async () => { try { await api('/api/clip?' + sq(), { method: 'POST', body: { text: $('#clipText').value } }); toast('휴대폰 클립보드에 넣었습니다'); } catch (e) { toast(e.message); } };
  $('#clipCopy').onclick = () => { navigator.clipboard.writeText($('#clipText').value); toast('PC 클립보드에 복사했습니다'); };
  $('#clipType').onclick = () => { sendText($('#clipText').value); toast('지금 커서가 있는 입력칸에 입력합니다'); };
  get();
  await p;
};

// ---------- 📁 휴대폰 파일 ----------
let fsCur = '/sdcard';
const kb = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
const fsJoin = (a, b) => (a.replace(/\/+$/, '') + '/' + b).replace(/\/+/g, '/');
const IMG_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;
async function fsLoad(p) {
  if (p) fsCur = p;
  window.fsOpened = serial();
  $('#fsPath').value = fsCur;
  const box = $('#fsList');
  if (!serial()) { box.innerHTML = '<div class="hint">휴대폰을 연결하세요</div>'; return; }
  box.innerHTML = '<div class="hint">불러오는 중…</div>';
  try {
    const r = await api(`/api/files/list?${sq()}&path=${encodeURIComponent(fsCur)}`);
    fsCur = r.path; $('#fsPath').value = fsCur;
    if (r.error) { box.innerHTML = `<div class="err">${esc(r.error)}</div>`; return; }
    box.innerHTML = r.items.length ? `<table class="grid fsTable">${r.items.map(i => `<tr data-n="${esc(i.name)}" data-d="${i.dir || i.link ? 1 : 0}">
      <td class="ic">${i.dir ? '📁' : i.link ? '🔗' : IMG_EXT.test(i.name) ? '🖼' : /\.(mp4|mkv|3gp|webm)$/i.test(i.name) ? '🎬' : /\.(apk)$/i.test(i.name) ? '📦' : '📄'}</td>
      <td class="nm" title="${esc(i.name)}&#10;${esc(i.time)}">${esc(i.name)}</td><td class="sz">${i.dir || i.link ? '' : kb(i.size)}</td>
      <td class="ac">${i.dir || i.link ? '' : `<button data-a="get" title="PC 로 받기">⬇</button>`}<button data-a="del" title="삭제">🗑</button></td></tr>`).join('')}</table>`
      : '<div class="hint">빈 폴더입니다. PC 파일을 여기로 끌어다 놓으면 보내집니다.</div>';
  } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}
$('#fsList').ondblclick = e => { const tr = e.target.closest('tr[data-n]'); if (!tr) return; if (tr.dataset.d === '1') fsLoad(fsJoin(fsCur, tr.dataset.n)); else fsPreview(fsJoin(fsCur, tr.dataset.n)); };
$('#fsList').onclick = async e => {
  const b = e.target.closest('button'), tr = e.target.closest('tr[data-n]');
  if (!b || !tr) return;
  const full = fsJoin(fsCur, tr.dataset.n);
  if (b.dataset.a === 'get') {
    if (IS_APP) { const r = await api('/api/files/pull-to-pc?' + sq(), { method: 'POST', body: { path: full } }); toast('받음 → ' + r.dir); api('/api/open-folder?name=downloads', { method: 'POST' }); }
    else { const a = document.createElement('a'); a.href = `/api/files/get?${sq()}&path=${encodeURIComponent(full)}`; a.download = tr.dataset.n; a.click(); }
  }
  if (b.dataset.a === 'del' && confirm(`휴대폰에서 "${tr.dataset.n}" 을(를) 지울까요? 되돌릴 수 없습니다.`)) { const r = await api('/api/files/delete?' + sq(), { method: 'POST', body: { path: full } }); if (r.out) toast(r.out); fsLoad(); }
};
function fsPreview(full) {
  const url = `/api/files/get?${sq()}&inline=1&path=${encodeURIComponent(full)}`;
  if (IMG_EXT.test(full)) modal(full.split('/').pop(), `<img src="${url}" style="max-width:100%;max-height:70vh;display:block;margin:auto">`);
  else if (/\.(txt|log|json|csv|xml|md)$/i.test(full)) fetch(url).then(r => r.text()).then(t => modal(full.split('/').pop(), `<pre>${esc(t.slice(0, 200000))}</pre>`));
  else toast('⬇ 버튼으로 PC 에 받아서 여세요');
}
$('#fsUp').onclick = () => { const p = fsCur.replace(/\/[^/]+\/?$/, '') || '/'; fsLoad(p); };
$('#fsGo').onclick = () => fsLoad($('#fsPath').value.trim() || '/sdcard');
$('#fsPath').onkeydown = e => { if (e.key === 'Enter') $('#fsGo').click(); };
$('#fsRefresh').onclick = () => fsLoad();
document.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => fsLoad(b.dataset.fs));
$('#fsMkdir').onclick = async () => {
  const ok = await modal('＋ 새 폴더', `<input id="fsNew" style="width:100%" placeholder="폴더 이름">`, [{ text: '취소' }, { text: '만들기', cls: 'primary', value: true }]);
  const n = ok && $('#fsNew').value.trim();
  if (n) { await api('/api/files/mkdir?' + sq(), { method: 'POST', body: { path: fsJoin(fsCur, n) } }); fsLoad(); }
};
async function fsUpload(files) {
  for (const f of files) {
    toast(`보내는 중: ${f.name} (${kb(f.size)})`);
    const r = await fetch(`/api/files/put?${sq()}&path=${encodeURIComponent(fsCur)}&name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { toast('실패: ' + (j.error || r.statusText)); break; }
  }
  toast(`${files.length}개 보냈습니다`);
  fsLoad();
}
$('#fsUpload').onclick = () => $('#fsFile').click();
$('#fsFile').onchange = () => { if ($('#fsFile').files.length) fsUpload([...$('#fsFile').files]); $('#fsFile').value = ''; };
$('#fsList').addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); $('#fsList').classList.add('dropping'); } });
$('#fsList').addEventListener('dragleave', () => $('#fsList').classList.remove('dropping'));
$('#fsList').addEventListener('drop', e => { $('#fsList').classList.remove('dropping'); if (e.dataTransfer.files.length) { e.preventDefault(); fsUpload([...e.dataTransfer.files]); } });

// ---------- ⏰ 예약 ----------
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const whenText = j => j.type === 'startup' ? '프로그램 시작할 때' : j.type === 'interval' ? `${j.minutes}분마다` : `매일 ${j.time}` + (j.days.length < 7 ? ` (${j.days.map(d => DAYS[d]).join('')})` : '');
const targetText = s => s === '*' ? '모든 기기' : s ? devName(s) : '첫 번째 기기';
async function scheduleForm(j) {
  j = j || { name: $('#projName').value.trim() || '내 자동화', type: 'daily', time: '07:00', days: [0, 1, 2, 3, 4, 5, 6], minutes: 30, serial: '', enabled: true };
  const devs = (window.devList || []).filter(d => d.state === 'device');
  const v = await modal(j.id ? '⏰ 예약 고치기' : '⏰ 지금 작업 공간을 예약에 추가', `
    <div class="grid2">
      <label>이름</label><input id="sName" value="${esc(j.name)}">
      <label>언제</label><select id="sType"><option value="daily">매일 정해진 시각</option><option value="interval">몇 분마다</option><option value="startup">프로그램 시작할 때</option></select>
      <label class="sDaily">시각</label><input class="sDaily" id="sTime" type="time" value="${esc(j.time)}">
      <label class="sDaily">요일</label><div class="sDaily">${DAYS.map((d, i) => `<label class="day"><input type="checkbox" class="sDay" value="${i}" ${j.days.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
      <label class="sInt">간격(분)</label><input class="sInt" id="sMin" type="number" min="1" value="${j.minutes}">
      <label>기기</label><select id="sSerial"><option value="">첫 번째 기기</option><option value="*">연결된 모든 기기</option>${devs.map(d => `<option value="${esc(d.serial)}">${esc(devName(d.serial))}</option>`).join('')}</select>
    </div>
    ${j.id ? '<label class="chk"><input type="checkbox" id="sCode"> 블록 내용을 <b>지금 작업 공간</b>으로 바꾸기</label>' : '<p class="hint">지금 작업 공간의 블록이 그대로 저장되어 실행됩니다.</p>'}`,
    [{ text: '취소' }, { text: '저장', cls: 'primary', value: 'save' }]);
  if (v !== 'save') return null;
  const body = { id: j.id, name: $('#sName').value, type: $('#sType').value, time: $('#sTime').value, days: [...document.querySelectorAll('.sDay:checked')].map(x => +x.value), minutes: +$('#sMin').value, serial: $('#sSerial').value, enabled: j.enabled !== false, project: $('#projName').value };
  if (!j.id || ($('#sCode') && $('#sCode').checked)) body.code = generateCode(workspace);
  return body;
}
// 모달이 열린 뒤 요소에 값/이벤트 연결
function bindScheduleForm(j) {
  setTimeout(() => {
    if (!$('#sType')) return;
    $('#sType').value = (j && j.type) || 'daily';
    $('#sSerial').value = (j && j.serial) || '';
    const upd = () => { document.querySelectorAll('.sDaily').forEach(e => e.style.display = $('#sType').value === 'daily' ? '' : 'none'); document.querySelectorAll('.sInt').forEach(e => e.style.display = $('#sType').value === 'interval' ? '' : 'none'); };
    $('#sType').onchange = upd; upd();
  }, 0);
}
async function editSchedule(j) {
  if (!j && !/A\.on\(/.test(generateCode(workspace))) return modal('예약할 블록이 없습니다', '<p>트리거 블록(예: ▶ 프로그램 시작할 때)과 동작을 먼저 만드세요.</p>');
  const pr = scheduleForm(j); bindScheduleForm(j);
  const body = await pr;
  if (!body) return showSchedules();
  try { await api('/api/schedules', { method: 'POST', body }); toast('예약을 저장했습니다'); } catch (e) { toast(e.message); }
  showSchedules();
}
async function showSchedules() {
  const list = await api('/api/schedules');
  const html = list.length ? `<table class="grid"><tr><th>켜기</th><th>이름</th><th>언제</th><th>기기</th><th>마지막 실행</th><th></th></tr>${list.map(j => `<tr data-id="${esc(j.id)}">
      <td><input type="checkbox" class="sOn" ${j.enabled ? 'checked' : ''}></td><td>${esc(j.name)}${j.running ? ' <span class="pill on">실행 중</span>' : ''}</td><td>${esc(whenText(j))}</td><td>${esc(targetText(j.serial))}</td>
      <td>${j.lastRun ? new Date(j.lastRun).toLocaleString() : '-'}</td>
      <td class="nowrap"><button data-a="run" title="지금 한 번 실행">▶</button><button data-a="stop" title="중지">■</button><button data-a="edit" title="고치기">✏</button><button data-a="del" title="삭제">🗑</button></td></tr>`).join('')}</table>`
    : '<p>아직 예약이 없습니다.</p>';
  const p = modal('⏰ 예약 실행', html + `<p class="hint">프로그램이 켜져 있는 동안(트레이 포함) 실행됩니다. 작업 공간 실행과 따로 돌아가서 동시에 여러 개를 돌릴 수 있어요.</p>`, [{ text: '＋ 지금 작업 공간을 예약에 추가', value: 'add', cls: 'primary' }, { text: '닫기' }]);
  const byId = id => list.find(j => j.id === id);
  document.querySelectorAll('.sOn').forEach(c => c.onchange = async () => { const j = byId(c.closest('tr').dataset.id); await api('/api/schedules', { method: 'POST', body: { ...j, enabled: c.checked } }); toast(c.checked ? '켰습니다' : '껐습니다'); });
  document.querySelectorAll('tr[data-id] button').forEach(b => b.onclick = async () => {
    const id = b.closest('tr').dataset.id;
    if (b.dataset.a === 'run') { try { const r = await api('/api/schedules/run?id=' + id, { method: 'POST' }); toast(r.devices ? `${r.devices}대에서 실행` : '연결된 기기가 없습니다'); } catch (e) { toast(e.message); } }
    if (b.dataset.a === 'stop') { await api('/api/schedules/stop?id=' + id, { method: 'POST' }); toast('중지했습니다'); }
    if (b.dataset.a === 'edit') editSchedule(byId(id));
    if (b.dataset.a === 'del' && confirm('이 예약을 지울까요?')) { await api('/api/schedules?id=' + id, { method: 'DELETE' }); showSchedules(); }
  });
  if (await p === 'add') editSchedule(null);
}
$('#btnSchedule').onclick = showSchedules;

// ---------- 📨 메신저 (설정 창 안) ----------
function messengerHtml(c, remote) {
  if (remote) return `<p class="hint">텔레그램: ${c.telegramToken ? '설정됨' : '없음'} · 디스코드: ${c.discordWebhook ? '설정됨' : '없음'} (이 PC 에서만 바꿀 수 있습니다)</p>`;
  return `<p class="hint">블록 <b>✈ 텔레그램으로 보내기 / 💬 디스코드로 보내기</b> 에 씁니다. 방법은 도움말 → 📨 메신저 알림.</p>
    <div class="grid2">
      <label>텔레그램 봇 토큰</label><input id="tgToken" value="${esc(c.telegramToken || '')}" placeholder="123456789:ABC... (@BotFather 에서 받음)">
      <label>텔레그램 채팅 ID</label><div><input id="tgChat" value="${esc(c.telegramChat || '')}" placeholder="봇에게 먼저 말을 건 뒤 찾기"> <button type="button" id="tgFind">찾기</button> <button type="button" id="tgTest">테스트</button></div>
      <label>디스코드 웹훅 URL</label><div><input id="dcHook" value="${esc(c.discordWebhook || '')}" placeholder="https://discord.com/api/webhooks/..."> <button type="button" id="dcTest">테스트</button></div>
    </div>`;
}
function messengerValues() { return $('#tgToken') ? { telegramToken: $('#tgToken').value, telegramChat: $('#tgChat').value, discordWebhook: $('#dcHook').value } : {}; }
function bindMessenger() {
  if (!$('#tgToken')) return;
  const test = async (kind) => { try { await api('/api/notify/test?' + sq(), { method: 'POST', body: { kind, cfg: messengerValues() } }); toast('보냈습니다. 메신저를 확인하세요'); } catch (e) { toast(e.message); } };
  $('#tgTest').onclick = () => test('telegram');
  $('#dcTest').onclick = () => test('discord');
  $('#tgFind').onclick = async () => {
    try {
      const list = await api('/api/notify/chats', { method: 'POST', body: { token: $('#tgToken').value } });
      if (!list.length) return toast('찾지 못했습니다. 텔레그램에서 봇에게 아무 말이나 보낸 뒤 다시 누르세요');
      $('#tgChat').value = list[0].id;
      toast(`찾음: ${list[0].name}` + (list.length > 1 ? ` 외 ${list.length - 1}개` : ''));
    } catch (e) { toast(e.message); }
  };
}

// ---------- 업데이트 확인 ----------
async function checkUpdate(force) {
  if (!force) { const last = +localStorage.getItem('adbblocks.updAt') || 0; if (Date.now() - last < 20 * 3600e3) return; }
  try {
    const u = await api('/api/update' + (force ? '?force=1' : ''));
    localStorage.setItem('adbblocks.updAt', Date.now());
    if (!u.newer) { if (force) toast(`최신 버전입니다 (v${u.current})`); return; }
    if (!force && localStorage.getItem('adbblocks.updSkip') === u.latest) return;
    const bar = $('#updBar');
    bar.innerHTML = `🎉 새 버전 <b>v${esc(u.latest)}</b> 이 나왔습니다 (지금 v${esc(u.current)}). <a href="${esc(u.download)}" target="_blank">⬇ 내려받기</a> <a href="#" id="updNotes">바뀐 점</a> <button id="updX" title="이 버전은 다시 알리지 않기">✕</button>`;
    bar.classList.remove('hidden');
    $('#updNotes').onclick = e => { e.preventDefault(); modal('v' + u.latest + ' 바뀐 점', `<pre style="white-space:pre-wrap">${esc(u.notes)}</pre><p><a href="${esc(u.url)}" target="_blank">GitHub 에서 보기</a></p>`); };
    $('#updX').onclick = () => { localStorage.setItem('adbblocks.updSkip', u.latest); bar.classList.add('hidden'); };
  } catch (e) { if (force) toast(e.message); }
}
