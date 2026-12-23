// ADB 블록 자동화 - 데스크톱 앱 (Electron)
// 내부 서버를 같은 프로세스에서 띄우고, 브라우저 대신 앱 창으로 보여 줍니다.
const { app, BrowserWindow, Menu, Tray, Notification, shell, dialog, nativeImage } = require('electron');
const path = require('path');

const ICON = path.join(__dirname, '..', 'build', 'icon.png');
const REPO = 'https://github.com/kimkisoo0505/adb-blocks';

let win = null;
let tray = null;
let port = 8787;
let quitting = false;
let engine = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  app.whenReady().then(boot);
}

app.setAppUserModelId('com.adbblocks.app'); // 윈도우 알림에 앱 이름 표시

async function boot() {
  try {
    // 설치본은 문서\ADB 블록 자동화 에 프로젝트·설정·스크린샷을 저장 (재설치해도 유지)
    if (app.isPackaged && !process.env.ADB_BLOCKS_DATA) process.env.ADB_BLOCKS_DATA = path.join(app.getPath('documents'), 'ADB 블록 자동화');
    const server = require('../server');
    engine = require('../lib/engine');
    port = await server.start();
  } catch (e) {
    dialog.showErrorBox('ADB 블록 자동화', '내부 서버를 시작하지 못했습니다.\n\n' + e.message);
    app.quit();
    return;
  }

  // 자동화가 보낸 PC 팝업: 창이 숨어 있어도 윈도우 알림으로 보여 줍니다.
  engine.bus.on('event', ev => {
    if (ev.type === 'popup' && Notification.isSupported()) {
      const n = new Notification({ title: ev.title || '알림', body: ev.msg || '', icon: ICON });
      n.on('click', showWindow);
      n.show();
    }
    if (ev.type === 'status') updateTray();
  });

  buildMenu();
  createTray();
  createWindow();
}

let startHidden = process.argv.includes('--hidden');
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    title: 'ADB 블록 자동화',
    icon: ICON,
    backgroundColor: '#1e1f24',
    show: false,
    webPreferences: { backgroundThrottling: false, spellcheck: false },
  });
  win.loadURL(`http://127.0.0.1:${port}/?app=1`);
  // Windows 시작 시 자동 실행(--hidden)이면 트레이에만 두고 창은 띄우지 않음
  win.once('ready-to-show', () => { if (startHidden) startHidden = false; else win.show(); });

  // 외부 링크는 기본 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // 창 닫기: 자동화가 돌고 있으면 트레이로 숨김
  win.on('close', e => {
    if (quitting) return;
    if (engine && engine.isRunning()) {
      e.preventDefault();
      win.hide();
      if (tray && !app.trayHintShown) {
        app.trayHintShown = true;
        tray.displayBalloon && tray.displayBalloon({ title: 'ADB 블록 자동화', content: '자동화는 계속 실행 중입니다. 트레이 아이콘에서 다시 열거나 종료하세요.', iconType: 'info' });
      }
    }
  });
  win.on('closed', () => { win = null; if (!quitting && !(engine && engine.isRunning())) app.quit(); });
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function quit() {
  quitting = true;
  try { engine && engine.stopProgram(); } catch {}
  // 한글 입력 때문에 바꿔 둔 휴대폰 키보드를 원래대로 (최대 2초)
  let done = false; const end = () => { if (!done) { done = true; app.quit(); } };
  try { require('../lib/helper').restoreAll().finally(end); } catch { end(); }
  setTimeout(end, 2000);
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.on('click', showWindow);
  updateTray();
}

function updateTray() {
  if (!tray) return;
  const running = engine && engine.isRunning();
  const n = running && engine.listRuns ? engine.listRuns().length : 0;
  tray.setToolTip('ADB 블록 자동화' + (running ? ` - 실행 중 ${n}개` : ''));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '열기', click: showWindow },
    { label: running ? `■ 자동화 모두 중지 (${n}개)` : '자동화 중지됨', enabled: !!running, click: () => engine.stopProgram() },
    { type: 'separator' },
    { label: '종료', click: quit },
  ]));
}

function openDir(name) {
  const dir = path.join(require('../lib/adb').DATA, name);
  require('fs').mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
}

function send(js) { if (win) win.webContents.executeJavaScript(js).catch(() => {}); }
const clickBtn = id => send(`document.getElementById(${JSON.stringify(id)})?.click()`);

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '파일', submenu: [
      { label: '새로 만들기', accelerator: 'CmdOrCtrl+N', click: () => clickBtn('btnNew') },
      { label: '열기…', accelerator: 'CmdOrCtrl+O', click: () => clickBtn('btnOpen') },
      { label: '저장', accelerator: 'CmdOrCtrl+S', click: () => clickBtn('btnSave') },
      { label: '예제', click: () => clickBtn('btnExamples') },
      { type: 'separator' },
      { label: '프로젝트 폴더 열기', click: () => openDir('projects') },
      { label: '캡처 폴더 열기', click: () => openDir('screenshots') },
      { label: '녹화 폴더 열기', click: () => openDir('recordings') },
      { label: '크롤링 결과 폴더 열기', click: () => openDir('crawl') },
      { type: 'separator' },
      { label: '종료', accelerator: 'Alt+F4', click: quit },
    ] },
    { label: '실행', submenu: [
      { label: '실행', accelerator: 'F5', click: () => clickBtn('btnRun') },
      { label: '중지', accelerator: 'Shift+F5', click: () => clickBtn('btnStop') },
      { type: 'separator' },
      { label: '실행 중인 목록', click: () => clickBtn('runState') },
      { label: '예약 실행…', click: () => clickBtn('btnSchedule') },
      { type: 'separator' },
      { label: '코드 보기', click: () => clickBtn('btnCode') },
      { label: '설정', click: () => clickBtn('btnSettings') },
    ] },
    { label: '휴대폰', submenu: [
      { label: '실시간 화면 켜기/끄기', click: () => clickBtn('btnLive') },
      { label: '화면 캡처', accelerator: 'CmdOrCtrl+Shift+S', click: () => clickBtn('btnCapture') },
      { label: '화면 녹화 시작/정지', accelerator: 'CmdOrCtrl+Shift+R', click: () => clickBtn('btnRecord') },
      { label: '글자 인식 (OCR)', click: () => clickBtn('btnOcr') },
      { label: '이미지 잘라내기 (이미지 찾기용)', click: () => clickBtn('btnCrop') },
      { label: '동작 기록 (터치 → 블록)', click: () => clickBtn('btnMacro') },
      { label: '파일 탐색기', click: () => send("openTab('files')") },
      { label: '클립보드', click: () => clickBtn('btnClip') },
      { type: 'separator' },
      { label: '앱 목록 패널', click: () => clickBtn('btnDock') },
      { label: '무선 연결', click: () => clickBtn('btnWireless') },
    ] },
    { label: '보기', submenu: [
      { label: '새로고침', role: 'reload' },
      { label: '확대', role: 'zoomIn' },
      { label: '축소', role: 'zoomOut' },
      { label: '원래 크기', role: 'resetZoom' },
      { type: 'separator' },
      { label: '전체 화면', role: 'togglefullscreen' },
      { label: '개발자 도구', role: 'toggleDevTools' },
    ] },
    { label: '도움말', submenu: [
      { label: '사용 방법', accelerator: 'F1', click: () => clickBtn('btnHelp') },
      { label: '처음 안내 다시 보기', click: () => send('showWelcome(true)') },
      { label: '안드로이드 버전별 지원 기능', click: () => send("showHelp('compat')") },
      { label: '업데이트 확인', click: () => send('checkUpdate(true)') },
      { type: 'separator' },
      { label: 'GitHub 페이지', click: () => shell.openExternal(REPO) },
      { label: '문제 신고', click: () => shell.openExternal(REPO + '/issues') },
      { type: 'separator' },
      { label: '정보', click: () => dialog.showMessageBox(win, { type: 'info', title: '정보', message: 'ADB 블록 자동화', detail: `버전 ${app.getVersion()}\n${REPO}`, icon: ICON }) },
    ] },
  ]));
}

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { /* 트레이에서 계속 실행될 수 있으므로 여기서 종료하지 않음 */ });
