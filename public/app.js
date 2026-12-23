// UI 로직
'use strict';
// 데스크톱 앱(Electron) 안에서 실행 중인지. 앱에서는 윈도우 알림을 앱이 직접 띄웁니다.
const IS_APP = /Electron/.test(navigator.userAgent);
const $ = s => document.querySelector(s);
const api = async (path, opts = {}) => {
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.blob();
  if (!r.ok) throw new Error((data && data.error) || r.statusText);
  return data;
};
const serial = () => $('#device').value || '';
const sq = () => 'serial=' + encodeURIComponent(serial());

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200); }
function modal(title, html, buttons = [{ text: '닫기' }]) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = html;
  const acts = $('#modalActions'); acts.innerHTML = '';
  return new Promise(resolve => {
    for (const b of buttons) {
      const el = document.createElement('button'); el.textContent = b.text; if (b.cls) el.className = b.cls;
      el.onclick = () => { $('#modal').classList.add('hidden'); resolve(b.value); };
      acts.appendChild(el);
    }
    $('#modal').classList.remove('hidden');
  });
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Blockly ----------
const workspace = Blockly.inject('blocklyDiv', {
  toolbox: TOOLBOX,
  grid: { spacing: 22, length: 3, colour: '#e3e6ea', snap: true },
  zoom: { controls: true, wheel: true, startScale: 0.9 },
  trashcan: true,
  move: { scrollbars: true, drag: true, wheel: false },
  renderer: 'zelos',
});
workspace.addChangeListener(Blockly.Events.disableOrphans);

const AUTOSAVE = 'adbblocks.autosave';
function wsState() { return Blockly.serialization.workspaces.save(workspace); }
function loadState(s) { workspace.clear(); if (s) Blockly.serialization.workspaces.load(s, workspace); }
workspace.addChangeListener(e => { if (!e.isUiEvent) localStorage.setItem(AUTOSAVE, JSON.stringify({ name: $('#projName').value, ws: wsState() })); });

// ---------- 기기 ----------
async function refreshDevices() {
  try {
    const list = await api('/api/devices');
    const sel = $('#device'), prev = sel.value;
    sel.innerHTML = '';
    if (!list.length) sel.innerHTML = '<option value="">기기 없음</option>';
    for (const d of list) {
      const o = document.createElement('option');
      o.value = d.serial;
      o.textContent = `${d.model || d.serial} ${d.state === 'device' ? '' : '(' + ({ unauthorized: '권한 허용 필요', offline: '오프라인' }[d.state] || d.state) + ')'}`;
      sel.appendChild(o);
    }
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
    const bad = list.find(d => d.state === 'unauthorized');
    if (bad) toast('휴대폰 화면에서 "USB 디버깅 허용"을 눌러주세요');
  } catch (e) {
    const r = await modal('ADB를 찾을 수 없습니다', `<p>${esc(e.message)}</p><p>Google 공식 platform-tools 를 자동으로 내려받아 설치할까요?</p>`, [{ text: '취소' }, { text: 'ADB 자동 설치', cls: 'primary', value: 1 }]);
    if (r) { toast('설치 중...'); await api('/api/setup-adb', { method: 'POST' }); toast('ADB 설치 완료'); refreshDevices(); }
  }
}
$('#btnRefresh').onclick = refreshDevices;

$('#btnWireless').onclick = async () => {
  const r = await modal('무선 ADB 연결', `
    <p><b>방법 1 (Android 11+ 무선 디버깅)</b>: 개발자 옵션 → 무선 디버깅 → "페어링 코드로 기기 페어링"</p>
    <label>페어링 주소 (IP:포트)</label><input id="wPairAddr" placeholder="192.168.0.10:37123">
    <label>페어링 코드</label><input id="wPairCode" placeholder="123456">
    <label>연결 주소 (무선 디버깅 화면의 IP:포트)</label><input id="wAddr" placeholder="192.168.0.10:5555">
    <p><b>방법 2</b>: USB 로 연결된 상태에서 "USB→무선 전환" 버튼을 누르면 5555 포트로 전환합니다.</p>`,
    [{ text: '닫기' }, { text: 'USB→무선 전환', value: 'tcpip' }, { text: '페어링', value: 'pair' }, { text: '연결', cls: 'primary', value: 'connect' }]);
  const addr = document.getElementById('wAddr').value.trim(), paddr = document.getElementById('wPairAddr').value.trim(), code = document.getElementById('wPairCode').value.trim();
  try {
    if (r === 'pair') toast((await api('/api/pair', { method: 'POST', body: { address: paddr, code } })).out);
    if (r === 'connect' || (r === 'pair' && addr)) toast((await api('/api/connect', { method: 'POST', body: { address: addr } })).out);
    if (r === 'tcpip') {
      const res = await api('/api/tcpip?' + sq(), { method: 'POST' });
      if (res.ip) { await new Promise(r => setTimeout(r, 2000)); toast((await api('/api/connect', { method: 'POST', body: { address: res.ip + ':5555' } })).out + ' — 이제 USB 를 뽑아도 됩니다'); }
      else toast('와이파이 IP 를 찾지 못했습니다: ' + res.out);
    }
  } catch (e) { toast(e.message); }
  refreshDevices();
};

// ---------- 실행 / 중지 ----------
function setRunning(on) {
  $('#btnRun').disabled = on; $('#btnStop').disabled = !on;
  const p = $('#runState'); p.textContent = on ? '실행 중' : '대기'; p.classList.toggle('on', on);
}
$('#btnRun').onclick = async () => {
  const code = generateCode(workspace);
  if (!/A\.on\(/.test(code)) return modal('실행할 블록이 없습니다', '<p>⚡ 트리거 카테고리에서 <b>▶ 프로그램 시작할 때</b> 같은 트리거 블록을 놓고, 그 안에 동작 블록을 넣어주세요.</p>');
  try { await api('/api/run', { method: 'POST', body: { code, serial: serial() } }); } catch (e) { toast(e.message); }
};
$('#btnStop').onclick = () => api('/api/stop', { method: 'POST' });
$('#btnCode').onclick = () => modal('생성된 코드', `<pre>${esc(generateCode(workspace))}</pre>`);

// ---------- 로그 / 이벤트 ----------
function addLog(ev) {
  const el = document.createElement('div');
  el.className = ev.level || '';
  const t = new Date(ev.time || Date.now());
  el.innerHTML = `<span class="t">${t.toTimeString().slice(0, 8)}</span> ${esc(ev.msg)}`;
  const box = $('#log'); box.appendChild(el);
  while (box.children.length > 500) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
}
$('#btnClearLog').onclick = () => { $('#log').innerHTML = ''; };
function connectEvents() {
  const es = new EventSource('/api/events');
  es.onmessage = m => {
    const ev = JSON.parse(m.data);
    if (ev.type === 'log') addLog(ev);
    else if (ev.type === 'status') setRunning(ev.running);
    else if (ev.type === 'popup') {
      modal(ev.title, `<p style="font-size:15px;white-space:pre-wrap">${esc(ev.msg)}</p>`);
      try { new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAAAAAP8A').play(); } catch (_) {}
      if (!IS_APP && window.Notification && Notification.permission === 'granted') new Notification(ev.title, { body: ev.msg });
    }
  };
  es.onerror = () => { setRunning(false); };
}
if (!IS_APP && window.Notification && Notification.permission === 'default') Notification.requestPermission();

// ---------- 사이드 탭 ----------
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.id === 'tab-' + b.dataset.tab));
  setTimeout(() => Blockly.svgResize(workspace), 0);
});

// 화면 미리보기
let shotBusy = false, lastUrl = null;
async function loadShot() {
  if (shotBusy || !serial()) return;
  shotBusy = true;
  try {
    const blob = await api('/api/screenshot?' + sq());
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(blob);
    $('#screen').src = lastUrl;
  } catch (e) { $('#inspect').textContent = '스크린샷 실패: ' + e.message; }
  shotBusy = false;
}
$('#btnShot').onclick = loadShot;
setInterval(() => { if ($('#autoShot').checked && document.querySelector('#tab-screen.active')) loadShot(); }, 1200);

let dragStart = null;
function imgCoords(e) {
  const img = $('#screen'), r = img.getBoundingClientRect();
  return { x: Math.round((e.clientX - r.left) * img.naturalWidth / r.width), y: Math.round((e.clientY - r.top) * img.naturalHeight / r.height), px: e.clientX - r.left + img.offsetLeft, py: e.clientY - r.top + img.offsetTop };
}
$('#screen').addEventListener('mousedown', e => { e.preventDefault(); dragStart = imgCoords(e); });
$('#screen').addEventListener('mouseup', async e => {
  if (!dragStart || !$('#screen').naturalWidth) return;
  const end = imgCoords(e), start = dragStart; dragStart = null;
  const m = $('#marker'); m.style.left = end.px + 'px'; m.style.top = end.py + 'px'; m.style.display = 'block';
  const isSwipe = Math.hypot(end.x - start.x, end.y - start.y) > 30;
  if ($('#clickMode').value === 'tap') {
    await api('/api/input?' + sq(), { method: 'POST', body: isSwipe ? { type: 'swipe', x1: start.x, y1: start.y, x2: end.x, y2: end.y, ms: 300 } : { type: 'tap', x: end.x, y: end.y } });
    setTimeout(loadShot, 600);
    return;
  }
  const box = $('#inspect');
  if (isSwipe) {
    box.innerHTML = `스와이프 (${start.x}, ${start.y}) → (${end.x}, ${end.y})<br><button id="addSwipe">+ 스와이프 블록 추가</button>`;
    $('#addSwipe').onclick = () => addBlock('act_swipe', { A0: start.x, A1: start.y, A2: end.x, A3: end.y });
    return;
  }
  box.innerHTML = `좌표 x=${end.x}, y=${end.y}  요소 확인 중...`;
  let el = null;
  try { el = await api(`/api/ui-at?${sq()}&x=${end.x}&y=${end.y}`); } catch (_) {}
  let html = `<b>좌표</b> x=${end.x}, y=${end.y} <button id="addTap">+ 탭 블록</button>`;
  if (el) {
    html += `\n<b>글자</b> ${esc(el.text)}\n<b>ID</b> ${esc(el.id)}\n<b>설명</b> ${esc(el.desc)}\n<b>클래스</b> ${esc(el.cls)}\n<b>앱</b> ${esc(el.pkg)}\n`;
    if (el.text) html += `<button id="addTapText">+ "${esc(el.text.slice(0, 15))}" 글자 탭 블록</button>`;
    if (el.id) html += `<button id="addTapId">+ ID 탭 블록</button>`;
    if (el.desc) html += `<button id="addTapDesc">+ 설명 탭 블록</button>`;
  }
  box.innerHTML = html;
  $('#addTap').onclick = () => addBlock('act_tap', { A0: end.x, A1: end.y });
  if (el && el.text) $('#addTapText').onclick = () => addBlock('act_tap_el', { A0: el.text }, { BY: 'text' });
  if (el && el.id) $('#addTapId').onclick = () => addBlock('act_tap_el', { A0: el.id }, { BY: 'id' });
  if (el && el.desc) $('#addTapDesc').onclick = () => addBlock('act_tap_el', { A0: el.desc }, { BY: 'desc' });
});
function addBlock(type, values = {}, fields = {}) {
  const state = { type, fields, inputs: {} };
  for (const [k, v] of Object.entries(values)) {
    state.inputs[k] = { shadow: typeof v === 'number' ? { type: 'math_number', fields: { NUM: v } } : { type: 'text', fields: { TEXT: v } } };
  }
  const b = Blockly.serialization.blocks.append(state, workspace);
  const m = workspace.getMetricsManager().getViewMetrics(true);
  b.moveTo(new Blockly.utils.Coordinate(m.left + 60, m.top + 60));
  b.select();
  toast('블록을 추가했습니다. 트리거 블록 안으로 끌어다 넣으세요');
}
document.querySelectorAll('.keys button').forEach(b => b.onclick = async () => {
  await api('/api/input?' + sq(), { method: 'POST', body: { type: 'key', key: b.dataset.key } });
  setTimeout(loadShot, 600);
});

// 상태
async function loadDeviceState() {
  const t = $('#stateTable'); t.innerHTML = '<tr><td>불러오는 중...</td></tr>';
  try {
    const s = await api(`/api/state?${sq()}&light=${$('#withLight').checked ? 1 : 0}`);
    const rows = [
      ['모델', s.model], ['안드로이드', s.android], ['현재 앱', s.fg && s.fg.pkg], ['액티비티', s.fg && s.fg.activity],
      ['배터리', s.battery && `${s.battery.level}% ${s.battery.charging ? '(충전 중)' : ''} ${s.battery.temperature ?? ''}℃`],
      ['화면 밝기 설정', s.brightness], ['화면', s.screenOn ? '켜짐' : '꺼짐'], ['와이파이', s.wifi ? '연결됨' : '끊김'],
      ['방향', s.orientation % 2 ? '가로' : '세로'], ['미디어 볼륨', s.volume], ['조도(lux)', s.light === undefined ? '(체크 시 표시)' : s.light],
    ];
    t.innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}${k === '현재 앱' && v ? ` <button onclick="navigator.clipboard.writeText('${esc(v)}');toast('복사됨')">복사</button>` : ''}</td></tr>`).join('');
  } catch (e) { t.innerHTML = `<tr><td>${esc(e.message)}</td></tr>`; }
}
$('#btnState').onclick = loadDeviceState;

// 앱 목록
let apps = [];
function renderApps() {
  const f = $('#appFilter').value.toLowerCase();
  $('#appList').innerHTML = apps.filter(a => a.toLowerCase().includes(f)).map(a => `<li>${esc(a)}</li>`).join('');
}
$('#btnApps').onclick = async () => { apps = await api(`/api/packages?${sq()}&all=${$('#appAll').checked ? 1 : 0}`); renderApps(); };
$('#appFilter').oninput = renderApps;
$('#appList').onclick = e => { if (e.target.tagName === 'LI') { navigator.clipboard.writeText(e.target.textContent); toast('복사됨: ' + e.target.textContent); } };

// ---------- 크롤러 (휴대폰 크롬) ----------
let webLast = null; // 마지막 가져오기 결과 { mode, sel, fields, result }
const webBusy = async (label, fn) => {
  const box = $('#webResult');
  box.innerHTML = `<div class="hint">${esc(label)}…</div>`;
  try { await fn(box); } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
};
const webShowInfo = i => { $('#webInfo').innerHTML = i && i.title !== undefined ? `<b>${esc(i.title)}</b><br><span>${esc(i.url)}</span>` : ''; if (i && i.url) $('#webUrl').value = i.url; };
function renderWebResult(r) {
  if (Array.isArray(r)) {
    if (!r.length) return '<div class="hint">결과 없음 (선택자를 확인하세요)</div>';
    const rows = r.slice(0, 200).map((row, i) => `<tr><td class="n">${i + 1}</td>${(Array.isArray(row) ? row : [row]).map(c => `<td>${esc(String(c).slice(0, 300))}</td>`).join('')}</tr>`).join('');
    return `<div class="hint">${r.length}개${r.length > 200 ? ' (200개까지 표시)' : ''}</div><table class="grid">${rows}</table>`;
  }
  return `<pre>${esc(typeof r === 'object' ? JSON.stringify(r, null, 2) : String(r))}</pre>`;
}
$('#btnWebOpen').onclick = () => webBusy('여는 중', async box => {
  const i = await api('/api/web/open', { method: 'POST', body: { serial: serial(), url: $('#webUrl').value } });
  webShowInfo(i); box.innerHTML = `<div class="hint">${i.ok ? '열었습니다' : '로딩 시간 초과 (일부만 읽혔을 수 있음)'}. 🔎 페이지 분석을 눌러 보세요.</div>`;
  setTimeout(loadShot, 300);
});
$('#webUrl').onkeydown = e => { if (e.key === 'Enter') $('#btnWebOpen').click(); };
$('#btnWebBack').onclick = () => webBusy('뒤로', async box => { webShowInfo(await api('/api/web/back', { method: 'POST', body: { serial: serial() } })); box.innerHTML = ''; setTimeout(loadShot, 300); });
$('#btnWebInfo').onclick = () => webBusy('확인 중', async box => { webShowInfo(await api('/api/web/info?' + sq())); box.innerHTML = ''; });
$('#btnWebAnalyze').onclick = () => webBusy('페이지 분석 중', async box => {
  const a = await api('/api/web/analyze', { method: 'POST', body: { serial: serial() } });
  webShowInfo(a);
  box.innerHTML = `<div class="stats">링크 ${a.links} · 이미지 ${a.images} · 표 ${a.tables} · 입력칸 ${a.inputs.length} · 글자 ${a.textLength}</div>` +
    (a.description ? `<div class="hint">${esc(a.description)}</div>` : '') +
    (a.headings.length ? `<div class="sub">제목줄</div><ul class="plain">${a.headings.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : '') +
    `<div class="sub">반복되는 목록 후보 (클릭하면 선택자 입력)</div>` +
    (a.lists.length ? a.lists.map(l => `<div class="cand" data-sel="${esc(l.selector)}"><code>${esc(l.selector)}</code> <b>${l.count}개</b>${l.links ? ' · 링크 포함' : ''}<br><small>${l.sample.map(esc).join(' / ')}</small></div>`).join('') : '<div class="hint">찾지 못했습니다</div>') +
    (a.inputs.length ? `<div class="sub">입력칸</div><ul class="plain">${a.inputs.map(x => `<li><code>${esc(x)}</code></li>`).join('')}</ul>` : '');
  box.querySelectorAll('.cand').forEach(el => el.onclick = () => { $('#webSel').value = el.dataset.sel; $('#webMode').value = 'list'; $('#btnWebTest').click(); });
});
$('#btnWebTest').onclick = () => webBusy('가져오는 중', async box => {
  const body = { serial: serial(), mode: $('#webMode').value, sel: $('#webSel').value.trim(), fields: $('#webFields').value.trim() };
  const r = await api('/api/web/query', { method: 'POST', body });
  webLast = { ...body, result: r.result };
  box.innerHTML = renderWebResult(r.result);
  if (body.mode === 'click') setTimeout(loadShot, 800);
});
$('#webSel').onkeydown = e => { if (e.key === 'Enter') $('#btnWebTest').click(); };
$('#btnWebBlock').onclick = () => {
  const m = $('#webMode').value, sel = $('#webSel').value.trim(), fields = $('#webFields').value.trim();
  if (!sel && m !== 'table') return toast('선택자를 입력하세요');
  const map = { list: ['web_list', { A0: sel }], rows: ['web_rows', { A0: sel, A1: fields }], table: ['web_table', { A0: sel || 'table' }], count: ['web_count', { A0: sel }], get: ['web_get', { A0: sel }], click: ['web_click', { A0: sel }] };
  addBlock(...map[m]);
};
async function webSave(format) {
  if (!webLast || !Array.isArray(webLast.result)) return toast('먼저 목록/표를 가져오세요');
  const def = `크롤링_${new Date().toISOString().slice(0, 10)}.${format}`;
  const ok = await modal(format.toUpperCase() + ' 저장', `<p>파일 이름 (crawl 폴더에 저장)</p><input id="saveName" style="width:100%" value="${esc(def)}">`, [{ text: '저장', value: true, cls: 'primary' }, { text: '취소' }]);
  const name = ok && $('#saveName').value.trim();
  if (!name) return;
  const data = format === 'csv' ? webLast.result.map(r => (Array.isArray(r) ? r : [r])) : webLast.result;
  const r = await api('/api/web/save', { method: 'POST', body: { file: name, format, data } });
  toast('저장됨: ' + r.file);
}
$('#btnWebCsv').onclick = () => webSave('csv');
$('#btnWebJson').onclick = () => webSave('json');
$('#btnWebFiles').onclick = async () => {
  const r = await api('/api/crawl');
  const kb = n => n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB';
  const list = r.files.length ? `<table class="grid">${r.files.map(f => `<tr><td><a href="/api/crawl/${encodeURIComponent(f.name)}" target="_blank">${esc(f.name)}</a></td><td>${kb(f.size)}</td><td>${new Date(f.time).toLocaleString()}</td></tr>`).join('')}</table>` : '<p>아직 저장된 결과가 없습니다.</p>';
  const v = await modal('크롤링 결과 파일', `<p class="hint">${esc(r.dir)}</p>${list}`, [{ text: '폴더 열기', value: 'open' }, { text: '닫기' }]);
  if (v === 'open') api('/api/crawl/open-folder', { method: 'POST' });
};

// 셸
async function runShell() { const r = await api('/api/shell?' + sq(), { method: 'POST', body: { cmd: $('#shellCmd').value } }); $('#shellOut').textContent = r.out; }
$('#btnShell').onclick = runShell;
$('#shellCmd').onkeydown = e => { if (e.key === 'Enter') runShell(); };

// ---------- 프로젝트 ----------
$('#btnSave').onclick = async () => {
  const name = $('#projName').value.trim() || '내 자동화';
  await api('/api/projects/' + encodeURIComponent(name), { method: 'POST', body: wsState() });
  toast('저장됨: ' + name);
};
async function pickList(title, url, loadUrl, deletable) {
  const list = await api(url);
  if (!list.length) return modal(title, '<p>항목이 없습니다.</p>');
  const promise = modal(title, `<ul>${list.map(n => `<li data-n="${esc(n)}"><span>${esc(n)}</span>${deletable ? '<button data-del="1">삭제</button>' : ''}</li>`).join('')}</ul>`);
  $('#modalBody').querySelectorAll('li').forEach(li => li.onclick = async e => {
    const n = li.dataset.n;
    if (e.target.dataset.del) { e.stopPropagation(); if (confirm(n + ' 을(를) 삭제할까요?')) { await api(url + '/' + encodeURIComponent(n), { method: 'DELETE' }); li.remove(); } return; }
    loadState(await api(loadUrl + encodeURIComponent(n)));
    $('#projName').value = n;
    $('#modal').classList.add('hidden');
    toast('불러옴: ' + n);
  });
  return promise;
}
$('#btnOpen').onclick = () => pickList('프로젝트 열기', '/api/projects', '/api/projects/', true);
$('#btnExamples').onclick = () => pickList('예제 불러오기 (현재 작업은 사라집니다)', '/api/examples', '/api/examples/', false);
$('#btnNew').onclick = () => { if (confirm('작업 공간을 비울까요?')) { workspace.clear(); $('#projName').value = '내 자동화'; } };

// 설정
$('#btnSettings').onclick = async () => {
  const c = await api('/api/config');
  const r = await modal('설정', `
    <label>ADB 경로 (비우면 자동 탐색)</label><input id="cfgAdb" value="${esc(c.adbPath)}" placeholder="C:\\platform-tools\\adb.exe">
    <p class="hint">현재 사용 중: ${esc(c.resolved)}</p>
    <label>트리거 감시 주기 (ms)</label><input id="cfgPoll" type="number" value="${c.pollInterval}">
    <p class="hint">짧을수록 반응이 빠르지만 휴대폰 부담이 늘어납니다. 기본 1500</p>`,
    [{ text: 'ADB 다시 설치', value: 'setup' }, { text: '취소' }, { text: '저장', cls: 'primary', value: 'save' }]);
  if (r === 'save') { await api('/api/config', { method: 'POST', body: { adbPath: document.getElementById('cfgAdb').value.trim(), pollInterval: +document.getElementById('cfgPoll').value } }); toast('저장됨'); refreshDevices(); }
  if (r === 'setup') { toast('다운로드 중...'); await api('/api/setup-adb', { method: 'POST' }); toast('완료'); refreshDevices(); }
};

// ---------- 시작 ----------
(async function init() {
  const saved = localStorage.getItem(AUTOSAVE);
  if (saved) { try { const s = JSON.parse(saved); $('#projName').value = s.name || '내 자동화'; loadState(s.ws); } catch (_) {} }
  if (!workspace.getTopBlocks().length) {
    try { loadState(await api('/api/examples/' + encodeURIComponent('01_시작하기'))); } catch (_) {}
  }
  connectEvents();
  await refreshDevices();
  setInterval(refreshDevices, 15000);
  if (serial()) loadShot();
})();
window.addEventListener('resize', () => Blockly.svgResize(workspace));
