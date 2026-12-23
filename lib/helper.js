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
// 한글 등 유니코드 입력: 클립보드에 넣고 붙여넣기 키(279)
async function typeUnicode(serial, text) {
  await clipSet(serial, text);
  await new Device(serial).shell('input keyevent 279', { ignoreError: true });
}
module.exports = { clipGet, clipSet, typeUnicode, ensure };
