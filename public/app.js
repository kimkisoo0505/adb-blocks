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
registerBlockHelp();

const AUTOSAVE = 'adbblocks.autosave';
function wsState() { return Blockly.serialization.workspaces.save(workspace); }
function loadState(s) { workspace.clear(); if (s) Blockly.serialization.workspaces.load(s, workspace); }
workspace.addChangeListener(e => { if (!e.isUiEvent) localStorage.setItem(AUTOSAVE, JSON.stringify({ name: $('#projName').value, ws: wsState() })); });

// ---------- 기기 ----------
async function refreshDevices() {
  try {
    const list = await api('/api/devices');
    window.devList = list;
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
    showDeviceHelp(!list.length ? 'none' : bad && !list.some(d => d.state === 'device') ? 'auth' : '');
    if (serial() !== updateDeviceSdk.last) updateDeviceSdk();
  } catch (e) {
    const r = await modal('ADB를 찾을 수 없습니다', `<p>${esc(e.message)}</p><p>Google 공식 platform-tools 를 자동으로 내려받아 설치할까요?</p>`, [{ text: '취소' }, { text: 'ADB 자동 설치', cls: 'primary', value: 1 }]);
    if (r) { toast('설치 중...'); await api('/api/setup-adb', { method: 'POST' }); toast('ADB 설치 완료'); refreshDevices(); }
  }
}
$('#btnRefresh').onclick = refreshDevices;
// 휴대폰이 없거나 허용 전일 때 화면 자리에 할 일을 안내
let lastDevState = null;
function showDeviceHelp(kind) {
  const box = $('#noDevice');
  if (!box) return;
  box.classList.toggle('on', !!kind);
  if (kind === 'none') box.innerHTML = `<div><b>📱 휴대폰이 연결되지 않았어요</b><br>
    ① 휴대폰 <b>설정 → 개발자 옵션 → USB 디버깅</b> 켜기<br>
    ② USB 케이블로 PC 에 연결 (데이터 케이블)<br>
    ③ 휴대폰에 뜨는 <b>"USB 디버깅 허용"</b> 누르기<br>
    <small>개발자 옵션이 없으면: 설정 → 휴대전화 정보 → 소프트웨어 정보 → 빌드 번호 7번 누르기</small><br>
    <button id="ndRefresh">⟳ 다시 찾기</button> <button id="ndWireless">📶 무선으로 연결</button> <button id="ndHelp">❓ 자세히</button></div>`;
  if (kind === 'auth') box.innerHTML = `<div><b>🔐 휴대폰에서 허용을 눌러 주세요</b><br>휴대폰 화면에 <b>"USB 디버깅을 허용하시겠습니까?"</b> 창이 떠 있어요.<br><b>"이 컴퓨터에서 항상 허용"</b>을 체크하고 <b>허용</b>을 누르세요.<br>창이 안 보이면 케이블을 뺐다가 다시 꽂아 보세요.<br><button id="ndRefresh">⟳ 다시 찾기</button></div>`;
  if ($('#ndRefresh')) $('#ndRefresh').onclick = refreshDevices;
  if ($('#ndWireless')) $('#ndWireless').onclick = () => $('#btnWireless').click();
  if ($('#ndHelp')) $('#ndHelp').onclick = () => showHelp('trouble');
  // 연결되면 실시간 화면 자동 시작
  if (lastDevState !== null && lastDevState !== '' && kind === '' && serial() && !live.running && LiveMirror.supported()) startLive();
  lastDevState = kind;
}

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
let runsNow = [];
function setRunning(on, runs) {
  runsNow = runs || (on ? runsNow : []);
  $('#btnStop').disabled = !on;
  const p = $('#runState'); p.textContent = on ? `실행 중 ${runsNow.length > 1 ? runsNow.length + '개' : ''}`.trim() : '대기'; p.classList.toggle('on', on);
  if (window.onRunsChanged) onRunsChanged(runsNow);
}
$('#btnRun').onclick = async () => {
  const code = generateCode(workspace);
  if (!/A\.on\(/.test(code)) return modal('실행할 블록이 없습니다', '<p>⚡ 트리거 카테고리에서 <b>▶ 프로그램 시작할 때</b> 같은 트리거 블록을 놓고, 그 안에 동작 블록을 넣어주세요.</p>');
  const t = $('#runTarget').value;
  let serials = [serial()];
  const ready = (window.devList || []).filter(d => d.state === 'device');
  if (t === 'all') serials = ready.map(d => d.serial);
  if (t === 'pick') serials = await pickDevices(ready);
  if (!serials.length || serials[0] === undefined) return toast('실행할 기기가 없습니다');
  try { await api('/api/run', { method: 'POST', body: { code, serial: serials[0], serials, name: $('#projName').value.trim() || '작업 공간' } }); if (serials.length > 1) toast(`${serials.length}대에서 실행합니다`); } catch (e) { toast(e.message); }
};
$('#btnStop').onclick = () => api('/api/stop', { method: 'POST' });
$('#btnCode').onclick = () => modal('생성된 코드', `<pre>${esc(generateCode(workspace))}</pre>`);

// ---------- 로그 / 이벤트 ----------
function addLog(ev) {
  const el = document.createElement('div');
  el.className = ev.level || '';
  const t = new Date(ev.time || Date.now());
  el.innerHTML = `<span class="t">${t.toTimeString().slice(0, 8)}</span> ${logLabel(ev)}${esc(ev.msg)}`;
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
    else if (ev.type === 'status') setRunning(ev.running, ev.runs);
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
function openTab(name) {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x.dataset.tab === name));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.id === 'tab-' + name));
  setTimeout(() => Blockly.svgResize(workspace), 0);
  if (name === 'files' && window.fsOpened !== serial()) fsLoad();
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => openTab(b.dataset.tab));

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
$('#btnShot').onclick = () => { stopLive(); loadShot(); };
setInterval(() => { if ($('#autoShot').checked && !live.running && document.querySelector('#tab-screen.active')) loadShot(); }, 1200);

// ---------- 실시간 미러링 ----------
const live = new LiveMirror($('#live'), {
  onInfo: i => { $('#liveInfo').textContent = i.error ? '⚠ ' + i.error : `${i.fps} fps · ${i.w}×${i.h}`; },
  onStop: () => { setLiveUi(false); $('#liveInfo').textContent = '실시간 화면이 끊겼습니다. ▶ 실시간 을 다시 누르세요'; },
});
function setLiveUi(on) {
  $('#screenWrap').classList.toggle('live', on);
  $('#btnLive').classList.toggle('on', on);
  $('#btnLive').textContent = on ? '■ 실시간 끄기' : '▶ 실시간';
}
function startLive() {
  if (!serial()) return toast('기기를 먼저 연결하세요');
  if (!LiveMirror.supported()) { toast('이 화면에서는 실시간 영상을 쓸 수 없습니다. 스크린샷 방식을 씁니다'); return loadShot(); }
  setLiveUi(true);
  $('#liveInfo').textContent = '연결 중…';
  live.start(`/api/mirror?${sq()}&quality=${$('#liveQuality').value}`);
}
function stopLive() { if (live.running) { live.stop(); } setLiveUi(false); $('#liveInfo').textContent = ''; }
$('#btnLive').onclick = () => (live.running ? stopLive() : startLive());
$('#liveQuality').onchange = () => { if (live.running) startLive(); };
// 실시간 중에는 화면을 따로 새로고침할 필요가 없음
const refreshScreen = (ms = 600) => { if (!live.running) setTimeout(loadShot, ms); };

// 캡처 / 녹화
$('#btnCapture').onclick = async () => { try { const r = await api('/api/capture?' + sq(), { method: 'POST' }); toast('캡처 저장: ' + r.file.split(/[\\/]/).pop()); } catch (e) { toast('캡처 실패: ' + e.message); } };
let recTimer = null;
async function setRecUi() {
  const s = await api('/api/record/status?' + sq()).catch(() => ({ on: false }));
  const b = $('#btnRecord');
  b.classList.toggle('on', s.on);
  b.textContent = s.on ? `⏹ 녹화 중 ${Math.floor(s.seconds / 60)}:${String(s.seconds % 60).padStart(2, '0')}` : '⏺ 녹화';
  clearTimeout(recTimer);
  if (s.on) recTimer = setTimeout(setRecUi, 1000);
}
$('#btnRecord').onclick = async () => {
  const s = await api('/api/record/status?' + sq());
  if (!s.on) { await api('/api/record/start?' + sq(), { method: 'POST' }); toast('녹화를 시작했습니다. 다시 누르면 저장합니다'); setRecUi(); return; }
  clearTimeout(recTimer);
  $('#btnRecord').textContent = '저장 중…';
  const r = await api('/api/record/stop?' + sq(), { method: 'POST' });
  setRecUi();
  if (r.files.length) toast('녹화 저장: ' + r.files.map(f => f.split(/[\\/]/).pop()).join(', '));
  else toast('녹화 파일을 가져오지 못했습니다');
};
$('#btnMediaFolder').onclick = async () => {
  const v = await modal('폴더 열기', '<p>어느 폴더를 열까요?</p>', [{ text: '📷 캡처', value: 'screenshots' }, { text: '🎥 녹화', value: 'recordings' }, { text: '닫기' }]);
  if (v) api('/api/open-folder?name=' + v, { method: 'POST' });
};

// 글자 인식(OCR): 화면 위에 인식한 글자 상자를 그리고, 누르면 블록으로 만들 수 있게 함
function clearOcrBoxes() { document.querySelectorAll('.ocrBox').forEach(b => b.remove()); }
function ocrPick(l) {
  $('#inspect').innerHTML = `<b>인식한 글자</b> ${esc(l.text)}\n<b>위치</b> x=${Math.round(l.box.x + l.box.w / 2)}, y=${Math.round(l.box.y + l.box.h / 2)}\n` +
    `<button id="ocrAddTap">+ 이 글자 인식해서 누르기 블록</button><button id="ocrAddFind">+ 보이는가 블록</button><button id="ocrAddTrg">+ 보이면 실행 트리거</button>`;
  $('#ocrAddTap').onclick = () => addBlock('ocr_tap', { A0: l.text });
  $('#ocrAddFind').onclick = () => addBlock('ocr_find', { A0: l.text });
  $('#ocrAddTrg').onclick = () => addBlock('trg_ocr_text', {}, { TEXT: l.text });
}
$('#btnOcr').onclick = async () => {
  if (!serial()) return toast('기기를 먼저 연결하세요');
  clearOcrBoxes();
  $('#inspect').textContent = '글자 인식 중…';
  try {
    const r = await api('/api/ocr?' + sq());
    if (!live.running) await loadShot();
    const el = live.running ? $('#live') : $('#screen');
    const rect = el.getBoundingClientRect(), s = rect.width / r.w;
    for (const l of r.lines) {
      if (!l.box) continue;
      const b = document.createElement('div');
      b.className = 'ocrBox';
      b.title = l.text;
      Object.assign(b.style, { left: el.offsetLeft + l.box.x * s + 'px', top: el.offsetTop + l.box.y * s + 'px', width: Math.max(6, l.box.w * s) + 'px', height: Math.max(6, l.box.h * s) + 'px' });
      b.onclick = ev => { ev.stopPropagation(); document.querySelectorAll('.ocrBox.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); ocrPick(l); };
      $('#screenWrap').appendChild(b);
    }
    $('#inspect').innerHTML = r.lines.length
      ? `<b>${r.lines.length}줄 인식</b> — 화면의 노란 상자나 아래 글자를 누르면 블록으로 만들 수 있어요. <button id="ocrClear">상자 지우기</button>\n` + r.lines.map((l, i) => `<a href="#" class="ocrLine" data-i="${i}">${esc(l.text)}</a>`).join('\n')
      : '인식한 글자가 없습니다.';
    document.querySelectorAll('.ocrLine').forEach(a => a.onclick = ev => { ev.preventDefault(); ocrPick(r.lines[+a.dataset.i]); });
    if ($('#ocrClear')) $('#ocrClear').onclick = clearOcrBoxes;
  } catch (e) { $('#inspect').textContent = '글자 인식 실패: ' + e.message; }
};

let dragStart = null;
function imgCoords(e) {
  // 실시간 영상(canvas)은 축소되어 있으므로 실제 휴대폰 해상도로 바꿈
  const el = live.running ? $('#live') : $('#screen'), r = el.getBoundingClientRect();
  let W = live.running ? live.devW || el.width : el.naturalWidth, Hh = live.running ? live.devH || el.height : el.naturalHeight;
  // 가로 화면이면 기기 크기(세로 기준)를 뒤집음
  if (live.running && (el.width > el.height) !== (W > Hh)) [W, Hh] = [Hh, W];
  return { x: Math.round((e.clientX - r.left) * W / r.width), y: Math.round((e.clientY - r.top) * Hh / r.height), px: e.clientX - r.left + el.offsetLeft, py: e.clientY - r.top + el.offsetTop };
}
const screenReady = () => (live.running ? $('#live').width > 0 : $('#screen').naturalWidth > 0);
for (const id of ['#screen', '#live']) {
  $(id).addEventListener('mousedown', e => { e.preventDefault(); clearOcrBoxes(); dragStart = { ...imgCoords(e), t: Date.now() }; if (cropMode) cropBegin(dragStart); });
  $(id).addEventListener('mousemove', e => { if (cropMode && dragStart) cropMove(imgCoords(e)); });
  $(id).addEventListener('mouseup', e => { if (cropMode && dragStart) { const st = dragStart; dragStart = null; return cropEnd(st, imgCoords(e)); } onScreenUp(e); focusKeyboard(); });
}
async function onScreenUp(e) {
  if (!dragStart || !screenReady()) return;
  const end = imgCoords(e), start = dragStart; dragStart = null;
  const m = $('#marker'); m.style.left = end.px + 'px'; m.style.top = end.py + 'px'; m.style.display = 'block';
  setTimeout(() => { m.style.display = 'none'; }, live.running ? 400 : 60000);
  const isSwipe = Math.hypot(end.x - start.x, end.y - start.y) > 30;
  const held = Date.now() - start.t;
  // 좌표 블록이 선택되어 있으면 휴대폰을 누르지 않고 그 블록에 좌표를 넣음
  if (fillCoords(start, end, held, isSwipe)) return;
  if ($('#clickMode').value === 'tap') {
    const body = isSwipe ? { type: 'swipe', x1: start.x, y1: start.y, x2: end.x, y2: end.y, ms: Math.min(1500, Math.max(120, held)) }
      : { type: 'tap', x: end.x, y: end.y, hold: held > 500 ? Math.min(3000, held) : 40 }; // 오래 누르면 길게 누르기
    macroRecord(body);
    syncInput(body, serial());
    await api('/api/fast-input?' + sq(), { method: 'POST', body });
    refreshScreen(700);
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
}
function addBlock(type, values = {}, fields = {}, quiet) {
  const state = { type, fields, inputs: {} };
  for (const [k, v] of Object.entries(values)) {
    state.inputs[k] = { shadow: typeof v === 'number' ? { type: 'math_number', fields: { NUM: v } } : { type: 'text', fields: { TEXT: v } } };
  }
  const b = Blockly.serialization.blocks.append(state, workspace);
  const m = workspace.getMetricsManager().getViewMetrics(true);
  b.moveTo(new Blockly.utils.Coordinate(m.left + 60, m.top + 60));
  b.select();
  if (!quiet) toast('블록을 추가했습니다. 트리거 블록 안으로 끌어다 넣으세요');
  else toast('블록을 놓았습니다. 트리거 블록 안으로 끌어다 넣으세요');
  return b;
}
document.querySelectorAll('.keys button').forEach(b => b.onclick = async () => {
  macroRecord({ type: 'key', key: b.dataset.key });
  syncInput({ type: 'key', key: b.dataset.key }, serial());
  await api('/api/fast-input?' + sq(), { method: 'POST', body: { type: 'key', key: b.dataset.key } });
  refreshScreen(600);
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
// ---------- 📦 앱 목록 패널 (항상 옆에 띄워 둠) ----------
let apps = [], fgPkg = '';
function renderApps() {
  const f = $('#appFilter').value.trim().toLowerCase();
  const list = apps.map(p => ({ p, n: appName(p) }))
    .filter(a => !f || a.p.toLowerCase().includes(f) || a.n.toLowerCase().includes(f))
    .sort((a, b) => (a.p === fgPkg ? -1 : b.p === fgPkg ? 1 : a.n.localeCompare(b.n, 'ko')));
  $('#appList').innerHTML = list.length ? list.map(a => `<li draggable="true" data-pkg="${esc(a.p)}" class="${a.p === fgPkg ? 'fg' : ''}" title="끌어서 작업 공간에 놓으면 '앱 열기' 블록">
      <span class="nm">${esc(a.n)}</span><span class="pk">${esc(a.p)}</span>
      <span class="acts"><button data-a="open" title="휴대폰에서 열기">▶</button><button data-a="stop" title="강제 종료">■</button><button data-a="block" title="'앱 열기' 블록 추가">＋</button><button data-a="trg" title="'앱이 실행되었을 때' 트리거 추가">⚡</button><button data-a="copy" title="패키지 이름 복사">복사</button><button data-a="more" title="앱 관리: 삭제·데이터·캐시">⋯</button></span></li>`).join('')
    : `<li class="hint">${apps.length ? '검색 결과가 없습니다' : serial() ? '⟳ 를 눌러 앱 목록을 불러오세요' : '휴대폰을 연결하면 앱 목록이 보여요'}</li>`;
}
async function loadApps() {
  if (!serial()) { apps = []; return renderApps(); }
  $('#appList').innerHTML = '<li class="hint">불러오는 중…</li>';
  try { apps = await api(`/api/packages?${sq()}&all=${$('#appAll').checked ? 1 : 0}`); } catch (e) { apps = []; }
  renderApps();
}
$('#btnApps').onclick = loadApps;
$('#appAll').onchange = loadApps;
$('#appFilter').oninput = renderApps;
async function appAction(a, pkg) {
  if (a === 'open') { await api('/api/shell?' + sq(), { method: 'POST', body: { cmd: `monkey -p ${pkg} -c android.intent.category.LAUNCHER 1` } }); toast(appName(pkg) + ' 열기'); }
  if (a === 'stop') { await api('/api/shell?' + sq(), { method: 'POST', body: { cmd: `am force-stop ${pkg}` } }); toast(appName(pkg) + ' 종료'); }
  if (a === 'block') addBlock('act_launch', { A0: pkg });
  if (a === 'trg') addBlock('trg_app_open', {}, { PKG: pkg });
  if (a === 'copy') { navigator.clipboard.writeText(pkg); toast('복사됨: ' + pkg); }
  if (a === 'more') appManage(pkg);
}
$('#appList').onclick = e => {
  const b = e.target.closest('button'), li = e.target.closest('li[data-pkg]');
  if (b && li) { e.stopPropagation(); appAction(b.dataset.a, li.dataset.pkg); }
};
$('#appList').ondblclick = e => { const li = e.target.closest('li[data-pkg]'); if (li) appAction('block', li.dataset.pkg); };
$('#appList').addEventListener('dragstart', e => { const li = e.target.closest('li[data-pkg]'); if (li) { e.dataTransfer.setData('text/x-adb-pkg', li.dataset.pkg); e.dataTransfer.effectAllowed = 'copy'; } });
// 작업 공간에 놓으면 그 자리에 '앱 열기' 블록
const bdiv = $('#blocklyDiv');
bdiv.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/x-adb-pkg')) { e.preventDefault(); bdiv.classList.add('dropping'); } });
bdiv.addEventListener('dragleave', () => bdiv.classList.remove('dropping'));
bdiv.addEventListener('drop', e => {
  bdiv.classList.remove('dropping');
  const pkg = e.dataTransfer.getData('text/x-adb-pkg');
  if (!pkg) return;
  e.preventDefault();
  const b = addBlock('act_launch', { A0: pkg }, {}, true);
  const r = bdiv.getBoundingClientRect(), m = workspace.getMetricsManager().getViewMetrics(true), s = workspace.scale;
  b.moveTo(new Blockly.utils.Coordinate(m.left + (e.clientX - r.left) / s, m.top + (e.clientY - r.top) / s));
});
// 지금 화면에 떠 있는 앱
async function pollForeground() {
  if (document.body.classList.contains('noDock') || !serial() || document.hidden) return;
  try {
    const f = await api('/api/foreground?' + sq());
    if (f.pkg && f.pkg !== fgPkg) {
      fgPkg = f.pkg;
      $('#fgApp').classList.add('on');
      $('#fgApp').innerHTML = `지금 화면: <b>${esc(appName(fgPkg))}</b><br><code>${esc(fgPkg)}</code><div class="acts"><button data-a="block" title="앱 열기 블록 추가">＋ 열기 블록</button><button data-a="trg" title="이 앱이 실행되면 트리거 추가">⚡ 트리거</button><button data-a="copy" title="패키지 이름 복사">복사</button><button data-a="more" title="앱 관리">⋯ 관리</button></div>`;
      $('#fgApp').querySelectorAll('button').forEach(b => b.onclick = () => appAction(b.dataset.a, fgPkg));
      renderApps();
    }
  } catch (_) {}
}
setInterval(pollForeground, 4000);
function setDock(open) {
  document.body.classList.toggle('noDock', !open);
  localStorage.setItem('adbblocks.dock', open ? '1' : '0');
  setTimeout(() => Blockly.svgResize(workspace), 0);
  if (open && !apps.length) loadApps();
}
$('#btnDock').onclick = () => setDock(document.body.classList.contains('noDock'));
$('#btnDockClose').onclick = () => setDock(false);

// ---------- 패널 크기 조절 ----------
function splitter(el, onMove) {
  el.addEventListener('mousedown', e => {
    e.preventDefault(); el.classList.add('drag'); document.body.classList.add('resizing');
    const move = ev => onMove(ev);
    const up = () => { el.classList.remove('drag'); document.body.classList.remove('resizing'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); Blockly.svgResize(workspace); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  });
}
const root = document.documentElement;
const savedSize = JSON.parse(localStorage.getItem('adbblocks.sizes') || '{}');
if (savedSize.side) root.style.setProperty('--sideW', savedSize.side + 'px');
if (savedSize.log) root.style.setProperty('--logH', savedSize.log + 'px');
const saveSize = () => localStorage.setItem('adbblocks.sizes', JSON.stringify(savedSize));
splitter($('#split1'), e => {
  const dockW = document.body.classList.contains('noDock') ? 0 : $('#appDock').offsetWidth;
  const w = Math.max(300, Math.min(innerWidth * 0.7, innerWidth - e.clientX - dockW));
  root.style.setProperty('--sideW', w + 'px'); savedSize.side = Math.round(w); saveSize(); Blockly.svgResize(workspace);
});
splitter($('#split2'), e => {
  const h = Math.max(60, Math.min(innerHeight * 0.6, innerHeight - e.clientY - 34));
  root.style.setProperty('--logH', h + 'px'); savedSize.log = Math.round(h); saveSize();
});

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
  refreshScreen(300);
});
$('#webUrl').onkeydown = e => { if (e.key === 'Enter') $('#btnWebOpen').click(); };
$('#btnWebBack').onclick = () => webBusy('뒤로', async box => { webShowInfo(await api('/api/web/back', { method: 'POST', body: { serial: serial() } })); box.innerHTML = ''; refreshScreen(300); });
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
  if (body.mode === 'click') refreshScreen(800);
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
  const promise = modal(title, `<ul>${list.map(n => `<li data-n="${esc(n)}"><span>${esc(n)}</span>${deletable ? '<button data-imp="1" title="이 프로젝트의 블록을 지금 작업 공간에 추가">블록 가져오기</button><button data-del="1">삭제</button>' : ''}</li>`).join('')}</ul>`);
  $('#modalBody').querySelectorAll('li').forEach(li => li.onclick = async e => {
    const n = li.dataset.n;
    if (e.target.dataset.imp) { e.stopPropagation(); $('#modal').classList.add('hidden'); return importBlocks(n); }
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
function remoteHtml(rs) {
  if (rs.isRemote) return `<div class="note">🌐 지금 다른 PC 에서 접속 중입니다. 원격 접속 설정은 프로그램이 설치된 PC 에서만 바꿀 수 있습니다.</div>`;
  const urls = rs.urls.length ? rs.urls.map(u => `<div><code>${esc(u.url)}</code> <button type="button" class="copyUrl" data-u="${esc(u.url)}">복사</button> <small>${esc(u.name)}</small></div>`).join('') : '';
  return `
    <label class="chk"><input type="checkbox" id="rmOn" ${rs.enabled ? 'checked' : ''}> <b>다른 PC 에서 접속 허용 (웹 서버)</b></label>
    <p class="hint">같은 와이파이·공유기에 연결된 다른 PC 의 브라우저(크롬·엣지)에서 이 프로그램을 그대로 쓸 수 있습니다.</p>
    <div class="grid2">
      <label>포트</label><input id="rmPort" type="number" value="${rs.port}">
      <label>아이디</label><input id="rmUser" value="${esc(rs.user)}">
      <label>비밀번호</label><div><input id="rmPass" value="${esc(rs.password)}" placeholder="비우면 자동으로 만듭니다"> <button type="button" id="rmGen">새로 만들기</button></div>
    </div>
    ${rs.running ? `<div class="note ok">✅ 접속 주소 (다른 PC 브라우저에 입력)${urls}</div>` : rs.enabled ? '<div class="note">⚠ 켜져 있지만 시작하지 못했습니다. 저장을 다시 눌러 보세요.</div>' : ''}
    <p class="hint">⚠ 접속한 사람은 휴대폰 조작과 자동화 실행을 모두 할 수 있습니다. 믿을 수 있는 사람에게만 비밀번호를 알려 주세요.
    처음 켜면 Windows 방화벽 허용 창이 뜰 수 있습니다 → <b>개인 네트워크 허용</b>을 누르세요.</p>`;
}
$('#btnSettings').onclick = async () => {
  const [c, rs, au] = await Promise.all([api('/api/config'), api('/api/remote').catch(() => ({ isRemote: true })), api('/api/autostart').catch(() => ({ supported: false }))]);
  const show = modal('⚙ 설정', `
    <h4>📱 ADB</h4>
    <label>ADB 경로 (비우면 자동 탐색)</label><input id="cfgAdb" value="${esc(c.adbPath)}" placeholder="C:\\platform-tools\\adb.exe" ${rs.isRemote ? 'disabled' : ''}>
    <p class="hint">현재 사용 중: ${esc(c.resolved)}</p>
    <label>트리거 감시 주기 (ms)</label><input id="cfgPoll" type="number" value="${c.pollInterval}" ${rs.isRemote ? 'disabled' : ''}>
    <p class="hint">트리거(앱 실행·밝기 등)를 몇 ms 마다 확인할지. 짧을수록 반응이 빠르지만 휴대폰 부담이 늘어납니다. 기본 1500</p>
    <h4>📨 메신저 알림</h4>${messengerHtml(c, rs.isRemote)}
    ${au.supported ? `<h4>🖥 시작</h4><label class="chk"><input type="checkbox" id="cfgAuto" ${au.on ? 'checked' : ''}> Windows 를 켤 때 자동으로 시작 (트레이에 조용히) — ⏰ 예약 실행에 필요</label>` : ''}
    <h4>🌐 원격 접속</h4>${remoteHtml(rs)}`,
    rs.isRemote ? [{ text: '닫기' }] : [{ text: 'ADB 다시 설치', value: 'setup' }, { text: '취소' }, { text: '저장', cls: 'primary', value: 'save' }]);
  // 모달 안 버튼
  document.querySelectorAll('.copyUrl').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.u); toast('복사됨: ' + b.dataset.u); });
  bindMessenger();
  if ($('#rmGen')) $('#rmGen').onclick = () => { const a = new Uint8Array(6); crypto.getRandomValues(a); $('#rmPass').value = btoa(String.fromCharCode(...a)).replace(/[+/=]/g, '').slice(0, 8); };
  const r = await show;
  if (r === 'save') {
    await api('/api/config', { method: 'POST', body: { adbPath: $('#cfgAdb').value.trim(), pollInterval: +$('#cfgPoll').value, ...messengerValues() } });
    if ($('#cfgAuto')) await api('/api/autostart', { method: 'POST', body: { on: $('#cfgAuto').checked } }).catch(() => {});
    try {
      const st = await api('/api/remote', { method: 'POST', body: { enabled: $('#rmOn').checked, port: +$('#rmPort').value, user: $('#rmUser').value, password: $('#rmPass').value } });
      if (st.running) {
        await modal('🌐 다른 PC 에서 접속', `<p>다른 PC 의 브라우저에 아래 주소를 입력하세요.</p>${st.urls.map(u => `<p><code style="font-size:15px">${esc(u.url)}</code></p>`).join('')}<p>아이디 <b>${esc(st.user)}</b> · 비밀번호 <b>${esc(st.password)}</b></p>`);
      } else toast('저장됨');
    } catch (e) { toast('원격 접속: ' + e.message); }
    refreshDevices();
  }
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
  setDock(localStorage.getItem('adbblocks.dock') !== '0');
  await refreshDevices();
  if (serial()) loadApps();
  showWelcome();
  setInterval(refreshDevices, 15000);
  // 기기가 있으면 실시간 화면을 바로 켬 (지원 안 되면 스크린샷)
  if (serial()) (LiveMirror.supported() ? startLive() : loadShot());
  $('#device').addEventListener('change', () => { if (live.running) startLive(); else loadShot(); setRecUi(); updateDeviceSdk(); if (document.querySelector('#tab-files.active')) fsLoad(); });
  Compat.watch(workspace);
  initVersion();
  setTimeout(() => checkUpdate(false), 4000);
})();
window.addEventListener('resize', () => Blockly.svgResize(workspace));

// 탭 설명: ✕ 로 접기 (접은 건 기억)
const hiddenTips = JSON.parse(localStorage.getItem('adbblocks.tips') || '[]');
document.querySelectorAll('.tabHelp').forEach(p => {
  const id = p.closest('.tab').id;
  if (hiddenTips.includes(id)) p.style.display = 'none';
  const x = document.createElement('button'); x.className = 'tipX'; x.textContent = '✕'; x.title = '이 설명 숨기기 (도움말 → 처음 안내에서 다시 볼 수 있어요)';
  x.onclick = () => { p.style.display = 'none'; hiddenTips.push(id); localStorage.setItem('adbblocks.tips', JSON.stringify(hiddenTips)); };
  p.prepend(x);
});
window.resetTips = () => { localStorage.removeItem('adbblocks.tips'); document.querySelectorAll('.tabHelp').forEach(p => (p.style.display = '')); };

// 도움말 · 단축키
$('#btnHelp').onclick = () => showHelp();
addEventListener('keydown', e => {
  if (e.key === 'F1') { e.preventDefault(); showHelp(); }
  if (IS_APP) return; // 데스크톱 앱은 메뉴 단축키가 처리
  if (e.key === 'F5' && !e.shiftKey) { e.preventDefault(); $('#btnRun').click(); }
  if (e.key === 'F5' && e.shiftKey) { e.preventDefault(); $('#btnStop').click(); }
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); $('#btnSave').click(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#btnOpen').click(); }
});
