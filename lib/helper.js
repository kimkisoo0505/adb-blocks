// 휴대폰 도우미 (lib/helper.dex) — 셸 권한으로 클립보드 읽기/쓰기. 한글 입력도 클립보드 붙여넣기로 처리
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Device } = require('./adb');

const DEX = path.join(__dirname, 'helper.dex');
const REMOTE = '/data/local/tmp/adbblocks.dex';
const HASH = crypto.createHash('md5').update(fs.readFileSync(DEX)).digest('hex').slice(0, 8);
const pushed = new Map(); // serial -> hash

async function ensure(serial) {
  if (pushed.get(serial) === HASH) return;
  const d = new Device(serial);
  const cur = (await d.shell(`cat ${REMOTE}.ver 2>/dev/null`, { ignoreError: true })).trim();
  if (cur !== HASH) {
    await d.adb(['push', DEX, REMOTE], { timeout: 30000 });
    await d.shell(`echo ${HASH} > ${REMOTE}.ver`, { ignoreError: true });
  }
  pushed.set(serial, HASH);
}
async function run(serial, args) {
  await ensure(serial);
  const out = await new Device(serial).shell(`CLASSPATH=${REMOTE} app_process / Helper ${args}`, { ignoreError: true, withErr: true, timeout: 20000 });
  return String(out);
}
async function clipGet(serial) {
  const out = await run(serial, 'clip-get');
  const m = /CLIP:([A-Za-z0-9+/=]*)/.exec(out);
  if (!m) throw new Error('클립보드를 읽지 못했습니다: ' + out.trim().split('\n').slice(-1)[0]);
  return Buffer.from(m[1], 'base64').toString('utf8');
}
async function clipSet(serial, text) {
  const out = await run(serial, 'clip-set ' + Buffer.from(String(text), 'utf8').toString('base64'));
  if (!/OK/.test(out)) throw new Error('클립보드에 넣지 못했습니다: ' + out.trim().split('\n').slice(-1)[0]);
}
// ---------- ADBKeyBoard (설치되어 있으면 한글 입력에 사용) ----------
// 입력하는 동안만 ADBKeyBoard 로 바꾸고, 잠시 입력이 없으면 원래 키보드로 되돌림
const ADBKBD = 'com.android.adbkeyboard/.AdbIME';
const kbd = new Map(); // serial -> { has, checked, prev, timer }
async function adbKeyboard(serial) {
  let st = kbd.get(serial);
  if (!st || Date.now() - st.checked > 30000) {
    const out = await new Device(serial).shell('ime list -s', { ignoreError: true });
    st = Object.assign(st || {}, { has: out.includes(ADBKBD), checked: Date.now() });
    kbd.set(serial, st);
  }
  return st;
}
async function typeWithAdbKeyboard(serial, text, st) {
  const d = new Device(serial);
  clearTimeout(st.timer);
  const cur = (await d.shell('settings get secure default_input_method', { ignoreError: true })).trim();
  if (cur !== ADBKBD) { st.prev = cur; await d.shell('ime set ' + ADBKBD, { ignoreError: true }); }
  // -f 0x10000000: 우선 처리 대기열 (없으면 구형 기기에서 10초 가까이 걸림)
  const out = await d.shell(`am broadcast -f 0x10000000 -a ADB_INPUT_B64 --es msg ${Buffer.from(String(text), 'utf8').toString('base64')}`, { ignoreError: true, withErr: true });
  st.timer = setTimeout(() => restoreKeyboard(serial).catch(() => {}), 4000);
  if (!/Broadcast completed/.test(out)) throw new Error('ADBKeyBoard 입력 실패');
}
async function restoreKeyboard(serial) {
  const st = kbd.get(serial);
  if (!st || !st.prev) return;
  clearTimeout(st.timer);
  const prev = st.prev; st.prev = null;
  await new Device(serial).shell('ime set ' + prev, { ignoreError: true });
}
// 한글 등 유니코드 입력: ADBKeyBoard 가 있으면 그것으로, 없으면 클립보드에 넣고 붙여넣기 키(279)
async function typeUnicode(serial, text) {
  const st = await adbKeyboard(serial).catch(() => null);
  if (st && st.has) { try { return await typeWithAdbKeyboard(serial, text, st); } catch (_) { /* 클립보드 방식으로 */ } }
  await clipSet(serial, text);
  await new Device(serial).shell('input keyevent 279', { ignoreError: true });
}
// 프로그램이 꺼질 때 키보드를 원래대로
function restoreAll() { return Promise.all([...kbd.keys()].map(s => restoreKeyboard(s).catch(() => {}))); }
module.exports = { clipGet, clipSet, typeUnicode, ensure, adbKeyboard, restoreKeyboard, restoreAll };
