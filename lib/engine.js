// 블록에서 생성된 코드를 실행하고 트리거를 감시하는 엔진
'use strict';
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { Device, devices, shq, spawnAdb, config, DATA } = require('./adb');
const crawl = require('./chrome');
const HU = require('./human');
const ocr = require('./ocr');
const mirrorMod = () => require('./mirror'); // 순환 참조 피하려고 늦게 불러옴
const IMG = require('./image');
const helper = require('./helper');
const notify = require('./notify');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const bus = new EventEmitter();
bus.setMaxListeners(100);

class StopError extends Error { constructor() { super('프로그램이 중지되었습니다'); this.stop = true; } }

const KEYCODES = {
  HOME: 3, BACK: 4, CALL: 5, ENDCALL: 6, VOLUME_UP: 24, VOLUME_DOWN: 25, POWER: 26, CAMERA: 27,
  ENTER: 66, DEL: 67, MENU: 82, SEARCH: 84, MEDIA_PLAY_PAUSE: 85, MEDIA_STOP: 86, MEDIA_NEXT: 87,
  MEDIA_PREVIOUS: 88, MUTE: 164, VOLUME_MUTE: 164, APP_SWITCH: 187, SLEEP: 223, WAKEUP: 224,
  TAB: 61, SPACE: 62, ESCAPE: 111, BRIGHTNESS_DOWN: 220, BRIGHTNESS_UP: 221, NOTIFICATION: 83,
  DPAD_UP: 19, DPAD_DOWN: 20, DPAD_LEFT: 21, DPAD_RIGHT: 22, DPAD_CENTER: 23, ASSIST: 219,
  SCREENSHOT: 120, ALL_APPS: 284, MOVE_HOME: 122, MOVE_END: 123, COPY: 278, PASTE: 279, CUT: 277,
};

const SETTINGS_PAGES = {
  main: 'android.settings.SETTINGS', wifi: 'android.settings.WIFI_SETTINGS', bluetooth: 'android.settings.BLUETOOTH_SETTINGS',
  display: 'android.settings.DISPLAY_SETTINGS', sound: 'android.settings.SOUND_SETTINGS', battery: 'android.intent.action.POWER_USAGE_SUMMARY',
  apps: 'android.settings.APPLICATION_SETTINGS', location: 'android.settings.LOCATION_SOURCE_SETTINGS', security: 'android.settings.SECURITY_SETTINGS',
  developer: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS', airplane: 'android.settings.AIRPLANE_MODE_SETTINGS', date: 'android.settings.DATE_SETTINGS',
  accessibility: 'android.settings.ACCESSIBILITY_SETTINGS', notification: 'android.settings.NOTIFICATION_SETTINGS', storage: 'android.settings.INTERNAL_STORAGE_SETTINGS',
  nfc: 'android.settings.NFC_SETTINGS', data: 'android.settings.DATA_ROAMING_SETTINGS', about: 'android.settings.DEVICE_INFO_SETTINGS',
};

const FAIL = o => /No shell command|Unknown|Error|usage|Exception|not found|Can't find/i.test(String(o));
function cmp(a, op, b) {
  a = Number(a); b = Number(b);
  switch (op) {
    case 'LT': return a < b; case 'LTE': return a <= b; case 'GT': return a > b;
    case 'GTE': return a >= b; case 'EQ': return a === b; case 'NEQ': return a !== b;
  }
  return false;
}

function stamp() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function log(level, msg) {
  bus.emit('event', { type: 'log', level, msg: String(msg), time: Date.now() });
}

// ------------------------------------------------------------------
// 실행 중인 프로그램
// ------------------------------------------------------------------
class Program {
  constructor(code, serial, opts = {}) {
    this.code = code;
    this.serial = serial;
    this.id = opts.id || 'main:' + serial;
    this.name = opts.name || '작업 공간';
    this.started = Date.now();
    this.strict = false;
    this.dev = new Device(serial);
    this.stopped = false;
    this.triggers = [];
    this.timers = new Set();
    this.children = new Set();
    this.lastEvent = {};
    this.vars = {};
    this.tickCount = 0;
    this.human = HU.settings({ on: false });
    crawl.chrome(serial).human = null;
    this.api = this.buildApi();
  }

  check() { if (this.stopped) throw new StopError(); }
  // 로그에 어느 실행(이름·기기)인지 붙임
  log(level, msg) { bus.emit('event', { type: 'log', level, msg: String(msg), time: Date.now(), run: this.id, runName: this.name, serial: this.serial }); }
  info() { return { id: this.id, name: this.name, serial: this.serial, started: this.started, triggers: this.triggers.length }; }

  sleep(ms) {
    return new Promise((resolve, reject) => {
      if (this.stopped) return reject(new StopError());
      const t = setTimeout(() => { this.timers.delete(t); this.stopped ? reject(new StopError()) : resolve(); }, Math.max(0, ms));
      this.timers.add(t);
      t._reject = reject;
    });
  }

  buildApi() {
    const P = this, d = this.dev;
    const log = (l, m) => P.log(l, m);
    // 못 찾았을 때: '찾지 못하면 오류' 가 켜져 있으면 오류를 내고, 아니면 경고만
    const notFound = msg => { if (P.strict) throw new Error(msg); log('warn', msg); return false; };
    const tapAt = async (x, y) => { await sh(`input tap ${n(x)} ${n(y)}`); };
    const imgFind = async (name, th) => {
      const shot = await d.screenshotRaw();
      const r = IMG.find(shot, String(name), Number(th) > 1 ? Number(th) / 100 : Number(th) || 0.8);
      P.imgLast = r && r.found ? r : null;
      return P.imgLast;
    };
    const act = fn => async (...a) => { P.check(); const r = await fn(...a); P.check(); return r; };
    const sh = c => d.shell(c, { ignoreError: true, withErr: true });
    const n = v => Math.round(Number(v) || 0);
    const web = () => crawl.chrome(P.serial);
    // 사람처럼 모드 도우미: hp = 랜덤 대기, hj = 좌표 흔들기, hEl = UI 요소 안 랜덤 위치
    const hp = async (scale = 1) => { const ms = HU.delayMs(P.human, scale); if (ms) await P.sleep(ms); };
    const hj = (x, y) => (P.human.on ? HU.jitter(n(x), n(y), P.human.jitter) : { x: n(x), y: n(y) });
    const hEl = el => { const r = el.rect; if (!P.human.on || r.x1 === undefined) return { x: r.cx, y: r.cy }; return HU.pointIn({ x: r.x1, y: r.y1, w: r.x2 - r.x1, h: r.y2 - r.y1 }); };

    const A = {
      // ---- 흐름 ----
      on: (type, params, handler) => { P.triggers.push({ type, params: params || {}, handler, prev: undefined, running: false, last: 0 }); },
      tick: async () => { P.check(); if (++P.tickCount % 200 === 0) await new Promise(r => setImmediate(r)); },
      wait: async s => { await P.sleep(Number(s) * 1000); },
      waitRandom: async (a, b) => { a = Number(a) || 0; b = Math.max(a, Number(b) || 0); const s = HU.rand(a, b); await P.sleep(s * 1000); return Math.round(s * 10) / 10; },
      // 사람처럼 동작: 켜면 모든 터치·웹 동작에 랜덤 대기, 랜덤 위치, 손가락 스크롤, 한 글자씩 입력
      human: (on, opts) => { P.human = HU.settings({ ...(opts || {}), on: !!on }); web().human = P.human; log('info', on ? `🧍 사람처럼 동작 켜짐 (대기 ${P.human.minDelay}~${P.human.maxDelay}초, 흔들기 ±${P.human.jitter}px)` : '🧍 사람처럼 동작 꺼짐'); },
      waitMs: async ms => { await P.sleep(Number(ms)); },
      stop: async () => { P.stop('블록에서 중지'); throw new StopError(); },
      log: async m => { P.check(); log('info', m); },
      ev: k => (P.lastEvent && P.lastEvent[k] !== undefined) ? P.lastEvent[k] : '',

      // ---- 알림 / 팝업 ----
      popupPC: act(async (title, msg) => { bus.emit('event', { type: 'popup', title: String(title), msg: String(msg) }); }),
      notify: act(async (title, text) => {
        if (P.noNotifyCmd) return P.phonePopup(title, text);
        const tag = 'adbblocks' + Date.now();
        const out = await sh(`cmd notification post -S bigtext -t ${shq(title)} ${shq(tag)} ${shq(text)}`);
        if (FAIL(out)) {
          P.noNotifyCmd = true;
          log('warn', '이 기기(Android 9 미만)는 ADB 알림을 지원하지 않아 화면 팝업으로 대신 표시합니다');
          await P.phonePopup(title, text);
        }
      }),
      toastBrowser: act(async (text) => P.phonePopup('', text)),
      phonePopup: act(async (title, text) => P.phonePopup(title, text)),
      vibrate: act(async ms => { const o = await sh(`cmd vibrator_manager synced -f oneshot ${n(ms) || 500}`); if (FAIL(o)) await sh(`cmd vibrator vibrate ${n(ms) || 500} adbblocks`); }),

      // ---- 앱 ----
      launchApp: act(async pkg => {
        const out = await sh(`monkey -p ${shq(pkg)} -c android.intent.category.LAUNCHER 1`);
        if (/No activities found|aborted/i.test(out)) log('warn', `앱을 열 수 없습니다: ${pkg}`);
      }),
      stopApp: act(async pkg => { await sh(`am force-stop ${shq(pkg)}`); }),
      restartApp: act(async pkg => { await sh(`am force-stop ${shq(pkg)}`); await P.sleep(500); await sh(`monkey -p ${shq(pkg)} -c android.intent.category.LAUNCHER 1`); }),
      startActivity: act(async comp => { await sh(`am start -n ${shq(comp)}`); }),
      openUrl: act(async url => { await sh(`am start -a android.intent.action.VIEW -d ${shq(url)}`); }),
      intent: act(async (action, data, extra) => {
        let c = `am start -a ${shq(action)}`;
        if (data) c += ` -d ${shq(data)}`;
        if (extra) c += ' ' + extra;
        return (await sh(c)).trim();
      }),
      broadcast: act(async (action, extra) => (await sh(`am broadcast -a ${shq(action)} ${extra || ''}`)).trim()),
      openSettings: act(async page => { await sh(`am start -a ${SETTINGS_PAGES[page] || page}`); }),
      installApk: act(async file => {
        log('info', 'APK 설치 중: ' + file);
        const out = await d.adb(['install', '-r', file], { timeout: 300000, ignoreError: true });
        log(/Success/.test(out) ? 'info' : 'warn', '설치 결과: ' + String(out).trim().split('\n').pop());
      }),
      uninstall: act(async pkg => { const o = await d.adb(['uninstall', pkg], { ignoreError: true }); log('info', '삭제: ' + String(o).trim()); }),
      clearData: act(async pkg => { await sh(`pm clear ${shq(pkg)}`); }),
      clearCache: act(async pkg => {
        const o = await sh(`pm clear --cache-only ${shq(pkg)}`);
        if (/Success/.test(o)) return log('info', '캐시 삭제: ' + pkg);
        await sh(`rm -rf /sdcard/Android/data/${String(pkg).replace(/[^\w.]/g, '')}/cache/* 2>/dev/null`);
        log('info', '캐시 삭제 (외부 저장소만, Android 14 미만): ' + pkg);
      }),
      trimCaches: act(async () => { await d.shell('pm trim-caches 999G', { ignoreError: true, timeout: 60000 }); log('info', '모든 앱 캐시를 정리했습니다'); }),
      enableApp: act(async (pkg, on) => { await sh(`pm ${on ? 'enable' : 'disable-user --user 0'} ${shq(pkg)}`); }),
      grant: act(async (pkg, perm, on) => { await sh(`pm ${on ? 'grant' : 'revoke'} ${shq(pkg)} ${shq(perm)}`); }),
      appInstalled: act(async pkg => /^package:/m.test(await sh(`pm path ${shq(pkg)}`))),
      appRunning: act(async pkg => (await sh(`pidof ${shq(pkg)}`)).trim() !== ''),

      // ---- 입력 ----
      tap: act(async (x, y) => { await hp(0.5); const p = hj(x, y); await sh(`input tap ${p.x} ${p.y}`); }),
      doubleTap: act(async (x, y) => { await hp(0.5); const p = hj(x, y), q = P.human.on ? HU.jitter(p.x, p.y, 3) : p; await sh(`input tap ${p.x} ${p.y}; input tap ${q.x} ${q.y}`); }),
      longPress: act(async (x, y, ms) => { await hp(0.5); const p = hj(x, y); x = p.x; y = p.y; if (P.human.on) ms = (n(ms) || 800) * HU.rand(0.9, 1.25); await sh(`input swipe ${n(x)} ${n(y)} ${n(x)} ${n(y)} ${n(ms) || 800}`); }),
      swipe: act(async (x1, y1, x2, y2, ms) => { await hp(0.5); const a = hj(x1, y1), b = hj(x2, y2); ms = n(ms) || 300; if (P.human.on) ms = n(ms * HU.rand(0.8, 1.3)); await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} ${ms}`); }),
      swipeDir: act(async dir => {
        const { w, h } = await d.screenSize();
        const cx = w / 2, cy = h / 2;
        const m = { UP: [cx, h * 0.75, cx, h * 0.25], DOWN: [cx, h * 0.25, cx, h * 0.75], LEFT: [w * 0.8, cy, w * 0.2, cy], RIGHT: [w * 0.2, cy, w * 0.8, cy] }[dir];
        await hp(0.5); const a = hj(m[0], m[1]), b = hj(m[2], m[3]); await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} ${P.human.on ? HU.randInt(220, 450) : 300}`);
      }),
      text: act(async t => {
        t = String(t);
        if (/^[\x20-\x7e]*$/.test(t)) {
          const esc = t.replace(/([\\'"`$&|;<>()*?!#~\[\]{}^])/g, '\\$1').replace(/ /g, '%s');
          await sh(`input text ${esc}`);
        } else {
          // 한글 등 유니코드: 클립보드에 넣고 붙여넣기 (Android 7+). 안 되면 ADBKeyBoard 앱
          try { await helper.typeUnicode(P.serial, t); }
          catch (e) {
            const out = await sh(`am broadcast -a ADB_INPUT_TEXT --es msg ${shq(t)}`);
            if (!/result=-1|result=0/.test(out)) log('warn', '한글 입력 실패: ' + e.message);
          }
        }
      }),
      key: act(async k => { const code = KEYCODES[k] !== undefined ? KEYCODES[k] : k; await sh(`input keyevent ${code}`); }),
      keyLong: act(async k => { const code = KEYCODES[k] !== undefined ? KEYCODES[k] : k; await sh(`input keyevent --longpress ${code}`); }),
      tapElement: act(async (by, value) => {
        const el = await d.findElement(by, value);
        if (!el) return notFound(`화면에서 "${value}" 요소를 찾지 못했습니다`);
        await hp(0.5); const p = hEl(el); await sh(`input tap ${p.x} ${p.y}`);
        return true;
      }),
      elementExists: act(async (by, value) => !!(await d.findElement(by, value))),
      elementText: act(async (by, value) => { const el = await d.findElement(by, value); return el ? (el.text || el['content-desc'] || '') : ''; }),
      waitElement: act(async (by, value, sec) => {
        const end = Date.now() + Number(sec) * 1000;
        while (Date.now() < end) {
          if (await d.findElement(by, value)) return true;
          await P.sleep(700);
        }
        return false;
      }),
      scrollFind: act(async (by, value, max, dir, tap) => {
        const { w, h } = await d.screenSize();
        for (let i = 0; i <= (Number(max) || 10); i++) {
          const el = await d.findElement(by, value);
          if (el) { if (tap) { await hp(0.5); const p = hEl(el); await sh(`input tap ${p.x} ${p.y}`); } return true; }
          const [y1, y2] = dir === 'UP' ? [h * 0.3, h * 0.7] : [h * 0.7, h * 0.3];
          const a = hj(w / 2, y1), b = hj(w / 2, y2); await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} ${P.human.on ? HU.randInt(300, 550) : 400}`);
          await P.sleep(600); await hp(0.4);
        }
        return notFound(`스크롤해도 "${value}" 을(를) 찾지 못했습니다`);
      }),
      // ---- 글자 인식 (OCR) ----
      ocrRead: act(async (x, y, w, h) => {
        const r = ocr.inRegion(await ocr.recognizePng(await d.screenshotPng()), w > 0 && h > 0 ? { x: n(x), y: n(y), w: n(w), h: n(h) } : null);
        return r.text;
      }),
      ocrFind: act(async text => { const f = ocr.find(await ocr.recognizePng(await d.screenshotPng()), text); P.ocrLast = f; return !!f; }),
      ocrPos: (k) => (P.ocrLast ? P.ocrLast[k] : -1),
      ocrTap: act(async text => {
        const f = ocr.find(await ocr.recognizePng(await d.screenshotPng()), text);
        P.ocrLast = f;
        if (!f) return notFound(`글자 인식: 화면에서 "${text}" 을(를) 찾지 못했습니다`);
        await hp(0.5);
        const p = P.human.on ? HU.pointIn(f.box) : { x: f.x, y: f.y };
        await sh(`input tap ${p.x} ${p.y}`);
        return true;
      }),
      ocrWait: act(async (text, sec) => {
        const end = Date.now() + (Number(sec) || 10) * 1000;
        while (Date.now() < end) {
          const f = ocr.find(await ocr.recognizePng(await d.screenshotPng()), text);
          if (f) { P.ocrLast = f; return true; }
          await P.sleep(500);
        }
        return false;
      }),
      ocrFile: act(async file => (await ocr.recognizeFile(path.isAbsolute(String(file)) ? String(file) : path.join(DATA, String(file)))).text),
      ocrWeb: act(async () => (await ocr.recognizePng(await web().screenshotPng(false))).text),      screenText: act(async () => (await d.uiDump()).map(x => x.text || x['content-desc']).filter(Boolean).join('\n')),

      // ---- 화면 / 전원 ----
      wake: act(async () => { await sh('input keyevent 224'); }),
      sleepScreen: act(async () => { await sh('input keyevent 223'); }),
      unlock: act(async pin => {
        await sh('input keyevent 224'); await P.sleep(400);
        await sh('wm dismiss-keyguard'); await P.sleep(300);
        const { w, h } = await d.screenSize();
        await sh(`input swipe ${n(w / 2)} ${n(h * 0.85)} ${n(w / 2)} ${n(h * 0.25)} 250`);
        if (pin) { await P.sleep(600); await sh(`input text ${String(pin).replace(/[^0-9A-Za-z]/g, '')}`); await sh('input keyevent 66'); }
      }),
      setBrightness: act(async v => { await sh('settings put system screen_brightness_mode 0'); await sh(`settings put system screen_brightness ${Math.max(0, Math.min(255, n(v)))}`); }),
      autoBrightness: act(async on => { await sh(`settings put system screen_brightness_mode ${on ? 1 : 0}`); }),
      rotation: act(async mode => {
        if (mode === 'AUTO') return sh('settings put system accelerometer_rotation 1');
        await sh('settings put system accelerometer_rotation 0');
        await sh(`settings put system user_rotation ${{ PORTRAIT: 0, LANDSCAPE: 1, REV_PORTRAIT: 2, REV_LANDSCAPE: 3 }[mode] || 0}`);
      }),
      screenTimeout: act(async s => { await sh(`settings put system screen_off_timeout ${n(s) * 1000}`); }),
      stayAwake: act(async on => { await sh(`svc power stayon ${on ? 'true' : 'false'}`); }),
      darkMode: act(async on => { await sh(`cmd uimode night ${on ? 'yes' : 'no'}`); }),
      fontScale: act(async v => { await sh(`settings put system font_scale ${Number(v) || 1}`); }),
      density: act(async v => { await sh(v ? `wm density ${n(v)}` : 'wm density reset'); }),

      // ---- 연결 / 소리 ----
      wifi: act(async on => { const o = await sh(`svc wifi ${on ? 'enable' : 'disable'}`); if (/Error|denied/i.test(o)) await sh(`cmd wifi set-wifi-enabled ${on ? 'enabled' : 'disabled'}`); }),
      mobileData: act(async on => { await sh(`svc data ${on ? 'enable' : 'disable'}`); }),
      bluetooth: act(async on => {
        let o = await sh(`cmd bluetooth_manager ${on ? 'enable' : 'disable'}`);
        if (FAIL(o)) o = await sh(`svc bluetooth ${on ? 'enable' : 'disable'}`);
        if (FAIL(o)) { log('warn', '이 기기는 ADB 로 블루투스를 직접 켜고 끌 수 없어 확인 창을 띄웁니다'); await sh(`am start -a android.bluetooth.adapter.action.REQUEST_${on ? 'ENABLE' : 'DISABLE'}`); }
      }),
      airplane: act(async on => {
        const o = await sh(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`);
        if (FAIL(o)) {
          await sh(`settings put global airplane_mode_on ${on ? 1 : 0}`);
          const b = await sh(`am broadcast -a android.intent.action.AIRPLANE_MODE --ez state ${on}`);
          if (/SecurityException|Permission/i.test(b)) { log('warn', '이 기기(Android 10 이하)는 비행기 모드를 직접 바꿀 수 없어 설정 화면을 엽니다'); await sh('am start -a android.settings.AIRPLANE_MODE_SETTINGS'); }
        }
      }),
      location: act(async on => { const o = await sh(`cmd location set-location-enabled ${on}`); if (FAIL(o)) await sh(`settings put secure location_mode ${on ? 3 : 0}`); }),
      nfc: act(async on => { await sh(`svc nfc ${on ? 'enable' : 'disable'}`); }),
      dnd: act(async on => { const o = await sh(`cmd notification set_dnd ${on ? 'priority' : 'off'}`); if (FAIL(o)) { await sh(`settings put global zen_mode ${on ? 1 : 0}`); log('warn', '구형 기기: zen_mode 설정값으로 방해금지를 시도했습니다 (기기에 따라 적용 안 될 수 있음)'); } }),
      setVolume: act(async (stream, v) => { await d.setVolume(n(stream), n(v)); }),
      ringerMode: act(async mode => {
        const o = await sh(`cmd audio set-ringer-mode ${mode}`);
        if (FAIL(o)) { if (mode === 'NORMAL') { await d.setVolume(2, 7); } else { await d.setVolume(2, 0); if (mode === 'VIBRATE') await sh('input keyevent 25'); } }
      }),
      media: act(async k => { await sh(`input keyevent ${KEYCODES[k]}`); }),

      // ---- 전화 / 메시지 ----
      call: act(async num => { await sh(`am start -a android.intent.action.CALL -d ${shq('tel:' + num)}`); }),
      dial: act(async num => { await sh(`am start -a android.intent.action.DIAL -d ${shq('tel:' + num)}`); }),
      endCall: act(async () => { await sh('input keyevent 6'); }),
      answerCall: act(async () => { await sh('input keyevent 5'); }),
      sms: act(async (num, body) => { await sh(`am start -a android.intent.action.SENDTO -d ${shq('sms:' + num)} --es sms_body ${shq(body)} --ez exit_on_sent true`); }),
      share: act(async t => { await sh(`am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT ${shq(t)}`); }),

      // ---- 파일 / 시스템 ----
      screenshot: act(async name => {
        const dir = path.join(DATA, 'screenshots');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, (name ? String(name).replace(/[\\/:*?"<>|]/g, '_') + '_' : '') + stamp() + '.png');
        fs.writeFileSync(file, await d.screenshotPng());
        log('info', '스크린샷 저장: ' + file);
        bus.emit('event', { type: 'screenshot' });
        return file;
      }),
      screenrecord: act(async sec => {
        const s = Math.max(1, Math.min(180, n(sec)));
        const remote = `/sdcard/adbblocks_${stamp()}.mp4`;
        log('info', `화면 녹화 ${s}초...`);
        await d.shell(`screenrecord --time-limit ${s} ${remote}`, { timeout: (s + 15) * 1000, ignoreError: true });
        const dir = path.join(DATA, 'recordings'); fs.mkdirSync(dir, { recursive: true });
        const local = path.join(dir, path.basename(remote));
        await d.adb(['pull', remote, local], { timeout: 120000, ignoreError: true });
        await sh(`rm ${remote}`);
        log('info', '녹화 저장: ' + local);
        return local;
      }),
      recordStart: act(async name => { const s = mirrorMod().startRecording(P.serial, { name: name || 'rec' }); P.recStarted = true; log('info', '⏺ 화면 녹화 시작' + (s.seconds ? ' (이미 녹화 중)' : '')); }),
      recordStop: act(async () => { const files = await mirrorMod().stopRecording(P.serial); P.recStarted = false; log('info', files.length ? '🎥 녹화 저장: ' + files.join(', ') : '녹화 중이 아닙니다'); return files[0] || ''; }),
      recording: () => mirrorMod().recording(P.serial).on,      shell: act(async c => (await d.shell(String(c), { ignoreError: true, withErr: true, timeout: 60000 })).trim()),
      adbCmd: act(async c => String(await d.adb(String(c).match(/(?:[^\s"]+|"[^"]*")+/g).map(s => s.replace(/^"|"$/g, '')), { ignoreError: true, timeout: 120000 })).trim()),
      push: act(async (local, remote) => { log('info', String(await d.adb(['push', local, remote], { timeout: 300000, ignoreError: true })).trim()); }),
      pull: act(async (remote, local) => { log('info', String(await d.adb(['pull', remote, local || path.join(DATA, 'downloads')], { timeout: 300000, ignoreError: true })).trim()); }),
      reboot: act(async mode => { await d.adb(mode ? ['reboot', mode] : ['reboot'], { ignoreError: true }); }),
      getSetting: act(async (ns, key) => (await sh(`settings get ${ns} ${shq(key)}`)).trim()),
      putSetting: act(async (ns, key, val) => { await sh(`settings put ${ns} ${shq(key)} ${shq(val)}`); }),
      saveFile: act(async (file, text, append) => {
        const p = path.isAbsolute(file) ? file : path.join(DATA, 'downloads', file);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        (append ? fs.appendFileSync : fs.writeFileSync)(p, String(text) + (append ? '\n' : ''));
      }),
      httpGet: act(async url => { const r = await fetch(url); return await r.text(); }),
      httpPost: act(async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: String(body) }); return await r.text(); }),
      setVar: (k, v) => { P.vars[k] = v; },

      // ---- 오류 처리 ----
      setError: e => { P.lastError = e && e.message ? e.message : String(e); log('warn', '⚠ 오류를 잡았습니다: ' + P.lastError); },
      lastError: () => P.lastError || '',
      fail: async msg => { P.check(); throw new Error(String(msg || '오류')); },
      strictMode: on => { P.strict = !!on; log('info', on ? '찾지 못하면 오류로 처리합니다' : '찾지 못해도 경고만 하고 계속합니다'); },
      retry: async (times, sec, fn) => {
        times = Math.max(1, Math.round(Number(times) || 1));
        for (let i = 1; ; i++) {
          try { return await fn(); }
          catch (e) {
            if (e.stop) throw e;
            if (i >= times) { log('error', `${times}번 시도했지만 실패: ${e.message}`); throw e; }
            log('warn', `실패 (${i}/${times}): ${e.message} → ${Number(sec) || 0}초 뒤 다시 시도`);
            await P.sleep((Number(sec) || 0) * 1000);
          }
        }
      },

      // ---- 이미지 찾기 ----
      imgFind: act(async (name, th) => !!(await imgFind(name, th))),
      imgTap: act(async (name, th) => {
        const r = await imgFind(name, th);
        if (!r) return notFound(`화면에서 이미지 "${name}" 을(를) 찾지 못했습니다`);
        await hp(0.5);
        const p = P.human.on ? HU.pointIn(r.box) : r;
        await tapAt(p.x, p.y);
        return true;
      }),
      imgWait: act(async (name, sec, th) => {
        const end = Date.now() + (Number(sec) || 10) * 1000;
        while (Date.now() < end) { if (await imgFind(name, th)) return true; await P.sleep(400); }
        return false;
      }),
      imgPos: k => (P.imgLast ? (k === 'score' ? Math.round(P.imgLast.score * 100) : P.imgLast[k]) : -1),

      // ---- 클립보드 ----
      clipGet: act(async () => helper.clipGet(P.serial)),
      clipSet: act(async t => { await helper.clipSet(P.serial, String(t)); }),
      paste: act(async () => { await sh('input keyevent 279'); }),

      // ---- 메신저 알림 ----
      telegram: act(async (text, photo) => { await notify.telegram(String(text), photo ? await d.screenshotPng() : null); log('info', '✈ 텔레그램 보냄'); }),
      discord: act(async (text, photo) => { await notify.discord(String(text), photo ? await d.screenshotPng() : null); log('info', '💬 디스코드 보냄'); }),

      // ---- 모바일 크롬 크롤러 ----
      webOpen: act(async (url, newTab) => { await hp(); const ok = await web().open(url, newTab); log('info', `🌐 ${url}${ok ? '' : ' (로딩 시간 초과)'}`); await web().humanRead(); }),
      webBack: act(async () => { await web().back(); }),
      webReload: act(async () => { await web().reload(); }),
      webWaitLoad: act(async () => web().waitLoad()),
      webWaitFor: act(async (css, sec) => web().waitFor(String(css), Number(sec) || 10)),
      webTitle: act(async () => (await web().info()).title),
      webUrl: act(async () => (await web().info()).url),
      webGet: act(async sel => web().call('get', String(sel))),
      webList: act(async sel => web().call('list', String(sel))),
      webCount: act(async css => web().call('count', String(css))),
      webExists: act(async css => (await web().call('count', String(css))) > 0),
      webHas: act(async text => web().call('has', String(text))),
      webRows: act(async (item, fields) => web().call('rows', String(item), String(fields || ''))),
      webTable: act(async css => web().call('table', String(css || 'table'))),
      webClick: act(async css => { const c = web(); const ok = c.isHuman ? await c.humanClick(String(css)) : await c.call('click', String(css)); if (!ok) notFound(`웹 요소 없음: ${css}`); await P.sleep(300); return ok; }),
      webClickText: act(async text => { const c = web(); const ok = c.isHuman ? await c.humanClickText(String(text)) : await c.call('clickText', String(text)); if (!ok) notFound(`웹 글자 없음: ${text}`); await P.sleep(300); return ok; }),
      webType: act(async (css, text, enter) => { const c = web(); const ok = c.isHuman ? await c.humanType(String(css), String(text), !!enter) : await c.call('type', String(css), String(text), !!enter); if (!ok) notFound(`입력칸 없음: ${css}`); return ok; }),
      webScroll: act(async (dir, px) => { const c = web(); if (c.isHuman) { await hp(0.5); await c.humanScroll(String(dir || 'down'), Number(px) || 0); } else { await c.call('scroll', String(dir || 'down'), Number(px) || 0); await P.sleep(500); } }),
      webAtBottom: act(async () => web().call('atBottom')),
      webEval: act(async js => web().eval(`(async () => { ${/\breturn\b/.test(js) ? js : 'return (' + js + ')'} })()`)),
      webAnalyze: act(async () => {
        const a = await web().call('analyze');
        log('info', `🔎 ${a.title}\n링크 ${a.links} · 이미지 ${a.images} · 표 ${a.tables} · 입력칸 ${a.inputs.length}\n` +
          a.lists.slice(0, 5).map(l => `  ${l.selector} (${l.count}개) 예: ${l.sample[0] || ''}`).join('\n'));
        return a;
      }),
      webScreenshot: act(async full => {
        const dir = path.join(DATA, 'screenshots'); fs.mkdirSync(dir, { recursive: true });
        const f = path.join(dir, `web_${stamp()}.png`);
        fs.writeFileSync(f, await web().screenshotPng(full));
        log('info', '웹 캡처 저장: ' + f); bus.emit('event', { type: 'screenshot' });
        return f;
      }),
      saveCsv: act(async (file, data, append, header) => {
        const f = crawl.saveCsv(file, data, { append: !!append, header: header && String(header).trim() ? String(header).split(',').map(s => s.trim()) : null });
        log('info', `💾 CSV 저장 (${Array.isArray(data) ? data.length : 1}행): ${f}`);
      }),
      saveJson: act(async (file, data) => { log('info', '💾 JSON 저장: ' + crawl.saveJson(file, data)); }),
      readJson: act(async file => { try { return JSON.parse(fs.readFileSync(crawl.resultPath(file, '.json'), 'utf8')); } catch (_) { return null; } }),
      toJson: v => JSON.stringify(v),
      fromJson: s => { try { return JSON.parse(s); } catch (_) { return null; } },
      field: (obj, key) => { if (obj == null) return ''; const v = /^\d+$/.test(String(key)) && Array.isArray(obj) ? obj[Number(key) - 1] : obj[key]; return v == null ? '' : v; },
      matchAll: (text, re) => { try { return [...String(text).matchAll(new RegExp(re, 'g'))].map(m => m[1] ?? m[0]); } catch (_) { return []; } },

      // ---- 값 읽기 ----
      battery: act(async () => (await d.battery()).level),
      batteryTemp: act(async () => (await d.battery()).temperature),
      charging: act(async () => (await d.battery()).charging),
      brightness: act(async () => d.brightness()),
      light: act(async () => d.ambientLight()),
      foreground: act(async () => (await d.foregroundApp()).pkg),
      activity: act(async () => { const f = await d.foregroundApp(); return f.pkg + '/' + f.activity; }),
      screenOn: act(async () => d.screenOn()),
      locked: act(async () => d.locked()),
      wifiOn: act(async () => d.wifiConnected()),
      ip: act(async () => d.ipAddress()),
      orientation: act(async () => ((await d.orientation()) % 2 === 1 ? 'landscape' : 'portrait')),
      volume: act(async s => d.volume(n(s))),
      callState: act(async () => ['idle', 'ringing', 'offhook'][await d.callState()]),
      pixel: act(async (x, y) => d.pixel(n(x), n(y))),
      screenLuma: act(async () => d.screenLuma()),
      model: act(async () => d.prop('ro.product.model')),
      androidVersion: act(async () => d.prop('ro.build.version.release')),
      prop: act(async k => d.prop(k)),
      screenW: act(async () => (await d.screenSize()).w),
      screenH: act(async () => (await d.screenSize()).h),
      notifText: act(async () => (await d.notifications()).map(x => `[${x.pkg}] ${x.title} ${x.text}`).join('\n')),
      clock: part => {
        const t = new Date();
        return { HOUR: t.getHours(), MINUTE: t.getMinutes(), SECOND: t.getSeconds(), DAY: t.getDate(), MONTH: t.getMonth() + 1, YEAR: t.getFullYear(), WEEKDAY: t.getDay(), HHMM: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, TS: Date.now() }[part];
      },
      colorNear: (a, b, tol) => {
        const p = c => { c = String(c).replace('#', ''); return [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16)); };
        const x = p(a), y = p(b);
        return Math.max(...x.map((v, i) => Math.abs(v - y[i]))) <= (Number(tol) || 0);
      },
    };
    return A;
  }

  // 휴대폰 화면에 팝업 페이지 띄우기 (adb reverse 로 PC 서버의 /popup 페이지를 엶)
  async phonePopup(title, text) {
    const d = this.dev, port = config.port || 8787;
    if (!this.reversed) { await d.adb(['reverse', `tcp:${port}`, `tcp:${port}`], { ignoreError: true }); this.reversed = true; }
    if (this.browser === undefined) {
      this.browser = '';
      for (const p of ['com.android.chrome', 'com.sec.android.app.sbrowser', 'com.naver.whale', 'org.mozilla.firefox', 'com.microsoft.emmx', 'com.android.browser']) {
        if (/^package:/m.test(await d.shell(`pm path ${p}`, { ignoreError: true }))) { this.browser = p; break; }
      }
    }
    const url = `http://127.0.0.1:${port}/popup?t=${encodeURIComponent(title || '')}&m=${encodeURIComponent(text || '')}&ts=${Date.now()}`;
    await d.shell(`am start -a android.intent.action.VIEW ${this.browser ? '-p ' + this.browser : ''} -d ${shq(url)} --es com.android.browser.application_id adbblocks`, { ignoreError: true });
  }

  // ------------------------------------------------------------------
  async start() {
    this.log('info', `▶ 프로그램 시작: ${this.name} (기기: ${this.serial || '기본'})`);
    emitStatus();
    try {
      const fn = new AsyncFunction('A', this.code);
      await fn(this.api);
    } catch (e) {
      if (!e.stop) { this.log('error', '코드 오류: ' + e.message); this.stop('오류'); return; }
    }
    if (this.stopped) return;
    const starts = this.triggers.filter(t => t.type === 'start');
    const others = this.triggers.filter(t => t.type !== 'start');
    for (const t of starts) this.fire(t, {});
    if (others.length === 0) {
      // 트리거가 없으면 시작 블록들이 끝날 때 종료
      const waitDone = async () => {
        while (!this.stopped && starts.some(t => t.running)) await new Promise(r => setTimeout(r, 200));
        if (!this.stopped) this.stop('완료');
      };
      waitDone();
      return;
    }
    this.log('info', `감시 중인 트리거 ${others.length}개`);
    for (const t of others.filter(t => t.type === 'logcat')) this.startLogcat(t);
    for (const t of others.filter(t => t.type === 'interval')) this.startInterval(t);
    if (others.some(t => t.type !== 'logcat' && t.type !== 'interval')) this.loop();
    else this.keepAlive();
  }

  async startInterval(t) {
    const ms = Math.max(200, Number(t.params.sec) * 1000);
    try { while (!this.stopped) { await this.sleep(ms); this.fire(t, {}); } } catch (_) {}
  }

  async keepAlive() {
    try { while (!this.stopped) await this.sleep(60000); } catch (_) {}
  }

  fire(t, event) {
    if (this.stopped || t.running) return;
    t.running = true;
    this.lastEvent = event;
    (async () => {
      try { await t.handler(); }
      catch (e) { if (!e.stop) this.log('error', `[${t.type}] 실행 오류: ${e.message}`); }
      finally { t.running = false; }
    })();
  }

  async loop() {
    const interval = Math.max(300, Number(config.pollInterval) || 1500);
    let lastDeviceOk = true;
    while (!this.stopped) {
      const started = Date.now();
      const cache = {};
      const get = (k, f) => (cache[k] = cache[k] || f().catch(() => null));
      // 기기 연결 상태
      let online = true;
      try {
        const list = await devices();
        online = list.some(x => (!this.serial || x.serial === this.serial) && x.state === 'device');
      } catch (_) { online = false; }
      for (const t of this.triggers.filter(t => t.type === 'device')) {
        const cur = online;
        if (t.prev === undefined) t.prev = cur;
        if (cur !== t.prev) { t.prev = cur; if ((t.params.state === 'connected') === cur) this.fire(t, { value: cur ? 'connected' : 'disconnected' }); }
      }
      if (online !== lastDeviceOk) { this.log(online ? 'info' : 'warn', online ? '기기가 다시 연결되었습니다' : '기기 연결이 끊어졌습니다'); lastDeviceOk = online; }

      if (online) {
        for (const t of this.triggers) {
          if (this.stopped) break;
          if (t.type === 'start' || t.type === 'logcat' || t.type === 'device' || t.type === 'interval') continue;
          try { await this.evaluate(t, get); } catch (e) { /* 일시 오류 무시 */ }
        }
      }
      const spent = Date.now() - started;
      try { await this.sleep(Math.max(100, interval - spent)); } catch (_) { break; }
    }
  }

  async evaluate(t, get) {
    const d = this.dev, p = t.params, now = Date.now();
    const slow = ms => { if (now - t.last < ms) return true; t.last = now; return false; };
    const edge = (cur, event, initFire) => {
      if (t.prev === undefined) { t.prev = initFire ? false : cur; }
      if (cur && !t.prev) this.fire(t, event);
      t.prev = cur;
    };
    switch (t.type) {
      case 'interval': break; // 별도 타이머(startInterval)에서 처리
      case 'time': {
        const tm = new Date(), hm = `${String(tm.getHours()).padStart(2, '0')}:${String(tm.getMinutes()).padStart(2, '0')}`;
        const target = String(p.time).trim().padStart(5, '0');
        const key = tm.toDateString() + hm;
        if (hm === target && t.prev !== key) { t.prev = key; this.fire(t, { value: hm }); }
        break;
      }
      case 'app_open': case 'app_close': case 'app_change': {
        const fg = await get('fg', () => d.foregroundApp());
        if (!fg || !fg.pkg) return;
        if (t.type === 'app_change') {
          if (t.prev === undefined) { t.prev = fg.pkg; return; }
          if (fg.pkg !== t.prev) { const old = t.prev; t.prev = fg.pkg; this.fire(t, { value: fg.pkg, from: old, activity: fg.activity }); }
          return;
        }
        const isOn = fg.pkg === p.pkg;
        if (t.type === 'app_open') edge(isOn, { value: fg.pkg, activity: fg.activity }, false);
        else edge(!isOn, { value: fg.pkg }, false);
        break;
      }
      case 'screen': {
        const on = await get('screen', () => d.screenOn());
        if (on === null) return;
        edge(p.state === 'on' ? on : !on, { value: on ? 'on' : 'off' }, false);
        break;
      }
      case 'unlock': {
        const [on, lk] = await Promise.all([get('screen', () => d.screenOn()), get('locked', () => d.locked())]);
        if (on === null || lk === null) return;
        edge(on && !lk, { value: 'unlocked' }, false);
        break;
      }
      case 'brightness': {
        const v = await get('bright', () => d.brightness());
        if (v === null || v < 0) return;
        edge(cmp(v, p.op, p.value), { value: v }, true);
        break;
      }
      case 'light': {
        if (slow(Math.max(2000, Number(config.pollInterval) || 1500))) return;
        const v = await get('light', () => d.ambientLight());
        if (v === null || v < 0) return;
        edge(cmp(v, p.op, p.value), { value: v }, true);
        break;
      }
      case 'screen_luma': {
        if (slow(3000)) return;
        const v = await get('luma', () => d.screenLuma());
        if (v === null) return;
        edge(cmp(v, p.op, p.value), { value: v }, true);
        break;
      }
      case 'battery': {
        const b = await get('bat', () => d.battery());
        if (!b || b.level < 0) return;
        edge(cmp(b.level, p.op, p.value), { value: b.level }, true);
        break;
      }
      case 'charging': {
        const b = await get('bat', () => d.battery());
        if (!b) return;
        edge(p.state === 'on' ? b.charging : !b.charging, { value: b.charging ? 'charging' : 'discharging' }, false);
        break;
      }
      case 'wifi': {
        const w = await get('wifi', () => d.wifiConnected());
        if (w === null) return;
        edge(p.state === 'on' ? w : !w, { value: w ? 'connected' : 'disconnected' }, false);
        break;
      }
      case 'orientation': {
        const o = await get('orient', () => d.orientation());
        if (o === null) return;
        const land = o % 2 === 1;
        edge(p.state === 'landscape' ? land : !land, { value: land ? 'landscape' : 'portrait' }, false);
        break;
      }
      case 'call': {
        const c = await get('call', () => d.callState());
        if (c === null) return;
        const want = { ringing: 1, offhook: 2, idle: 0 }[p.state];
        edge(c === want, { value: p.state }, false);
        break;
      }
      case 'volume': {
        const v = await get('vol' + p.stream, () => d.volume(p.stream || 3));
        if (v === null || v < 0) return;
        edge(cmp(v, p.op, p.value), { value: v }, true);
        break;
      }
      case 'notification': {
        if (slow(2500)) return;
        const list = await get('notif', () => d.notifications());
        if (!list) return;
        const keys = new Set(list.map(x => x.pkg + '|' + x.title + '|' + x.text));
        if (t.prev === undefined) { t.prev = keys; return; }
        const kw = String(p.text || '').toLowerCase();
        for (const x of list) {
          const k = x.pkg + '|' + x.title + '|' + x.text;
          if (!t.prev.has(k) && (!kw || k.toLowerCase().includes(kw))) { this.fire(t, { value: x.text, title: x.title, pkg: x.pkg }); break; }
        }
        t.prev = keys;
        break;
      }
      case 'screen_text': {
        if (slow(2500)) return;
        const nodes = await get('ui', () => d.uiDump());
        if (!nodes) return;
        const kw = String(p.text).toLowerCase();
        const found = nodes.find(x => ((x.text || '') + ' ' + (x['content-desc'] || '')).toLowerCase().includes(kw));
        edge(!!found, { value: found ? (found.text || found['content-desc']) : '', x: found && found.rect ? found.rect.cx : 0, y: found && found.rect ? found.rect.cy : 0 }, true);
        break;
      }
      case 'web_text': {
        // 휴대폰 크롬 페이지에 글자가 나타나면 (크롬이 앞 화면일 때만 확인)
        if (slow(Math.max(2000, Number(p.sec || 3) * 1000))) return;
        const fg = await get('fg', () => d.foregroundApp());
        if (!fg || fg.pkg !== 'com.android.chrome') { edge(false, {}, true); return; }
        const c = crawl.chrome(this.serial);
        const has = await c.call('has', String(p.text)).catch(() => false);
        const info = has ? await c.info().catch(() => ({})) : {};
        edge(!!has, { value: info.url || '', title: info.title || '' }, true);
        break;
      }
      case 'ocr_text': {
        // 화면 글자 인식(OCR)으로 글자가 보이면 (게임·이미지 속 글자도 됨)
        if (slow(Math.max(1500, Number(p.sec || 3) * 1000))) return;
        const png = await get('png', () => d.screenshotPng());
        if (!png) return;
        const r = await get('ocr', () => ocr.recognizePng(png));
        if (!r) return;
        const f = ocr.find(r, p.text);
        edge(!!f, { value: f ? f.text : '', x: f ? f.x : 0, y: f ? f.y : 0 }, true);
        break;
      }
      case 'image': {
        // 저장한 이미지가 화면에 보이면
        if (slow(Math.max(1500, Number(p.sec || 2) * 1000))) return;
        const shot = await get('raw', () => d.screenshotRaw());
        if (!shot) return;
        const gray = await get('gray', async () => IMG.grayFromRaw(shot));
        let r = null; try { r = IMG.find(shot, p.name, Number(p.th) > 1 ? Number(p.th) / 100 : 0.8, gray); } catch (e) { this.log('warn', e.message); }
        const ok = !!(r && r.found);
        edge(ok, { value: ok ? Math.round(r.score * 100) : 0, x: ok ? r.x : 0, y: ok ? r.y : 0 }, true);
        break;
      }
      case 'pixel': {
        if (slow(2000)) return;
        const c = await get('px' + p.x + '_' + p.y, () => d.pixel(Math.round(p.x), Math.round(p.y)));
        if (!c) return;
        edge(this.api.colorNear(c, p.color, p.tol || 20), { value: c }, true);
        break;
      }
      case 'condition': {
        // 사용자 정의 조건: params.fn 은 async 함수
        if (t.running) return;
        let v = false;
        try { v = !!(await p.fn()); } catch (e) { if (e.stop) throw e; }
        edge(v, { value: v }, true);
        break;
      }
    }
  }

  startLogcat(t) {
    const args = (this.serial ? ['-s', this.serial] : []).concat(['logcat', '-v', 'brief', '-T', '1']);
    const proc = spawnAdb(args);
    this.children.add(proc);
    let buf = '';
    const kw = String(t.params.text || '');
    proc.stdout.on('data', chunk => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/); buf = lines.pop();
      for (const line of lines) if (kw && line.includes(kw)) { this.fire(t, { value: line }); }
    });
    proc.on('exit', () => {
      this.children.delete(proc);
      if (!this.stopped) setTimeout(() => !this.stopped && this.startLogcat(t), 2000);
    });
  }

  stop(reason) {
    if (this.stopped) return;
    this.stopped = true;
    for (const t of this.timers) { clearTimeout(t); try { t._reject(new StopError()); } catch (_) {} }
    this.timers.clear();
    for (const c of this.children) { try { c.kill(); } catch (_) {} }
    if (this.recStarted) { this.recStarted = false; mirrorMod().stopRecording(this.serial).then(f => f.length && this.log('info', '🎥 프로그램이 끝나 녹화를 저장했습니다: ' + f.join(', '))).catch(() => {}); }
    this.log('info', `■ 프로그램 종료${reason ? ' (' + reason + ')' : ''}`);
    if (runs.get(this.id) === this) runs.delete(this.id);
    emitStatus();
  }
}

// ---- 여러 프로그램 동시 실행 (기기별·예약별로 id 가 다름) ----
const runs = new Map();
function listRuns() { return [...runs.values()].map(p => p.info()); }
function emitStatus() { bus.emit('event', { type: 'status', running: runs.size > 0, runs: listRuns() }); }
function runProgram(code, serial, opts = {}) {
  const id = opts.id || 'main:' + (serial || '');
  if (runs.has(id)) runs.get(id).stop('다시 실행');
  const p = new Program(code, serial, { ...opts, id });
  runs.set(id, p);
  p.start();
  return p;
}
// id 를 주면 그것만, 아니면 모두 중지
function stopProgram(id) {
  if (id) { if (runs.has(id)) runs.get(id).stop('사용자 중지'); return; }
  for (const p of [...runs.values()]) p.stop('사용자 중지');
}
function isRunning() { return runs.size > 0; }

module.exports = { runProgram, stopProgram, isRunning, listRuns, bus, log, KEYCODES };
