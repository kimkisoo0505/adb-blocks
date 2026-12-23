// 메신저로 알림 보내기 (텔레그램 봇, 디스코드 웹훅). 설정은 ⚙ 설정 → 메신저 알림
'use strict';
const { config } = require('./adb');

async function check(r, what) {
  if (r.ok) return;
  let msg = r.status + ' ' + r.statusText;
  try { const j = await r.json(); msg = j.description || j.message || msg; } catch (_) {}
  throw new Error(`${what} 보내기 실패: ${msg}`);
}
async function telegram(text, png, cfg = config) {
  const token = String(cfg.telegramToken || '').trim(), chat = String(cfg.telegramChat || '').trim();
  if (!token || !chat) throw new Error('텔레그램 설정이 없습니다. ⚙ 설정 → 메신저 알림에서 봇 토큰과 채팅 ID 를 넣으세요');
  const base = `https://api.telegram.org/bot${token}`;
  if (png) {
    const fd = new FormData();
    fd.append('chat_id', chat); fd.append('caption', String(text).slice(0, 1000));
    fd.append('photo', new Blob([png], { type: 'image/png' }), 'screen.png');
    return check(await fetch(base + '/sendPhoto', { method: 'POST', body: fd }), '텔레그램');
  }
  await check(await fetch(base + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: String(text).slice(0, 4000) }) }), '텔레그램');
}
// 봇에게 먼저 말을 건 사람/그룹의 채팅 ID 찾기
async function telegramChats(token) {
  const r = await fetch(`https://api.telegram.org/bot${String(token).trim()}/getUpdates`);
  await check(r, '텔레그램');
  const j = await r.json(), seen = new Map();
  for (const u of j.result || []) { const c = (u.message || u.channel_post || u.my_chat_member || {}).chat; if (c) seen.set(c.id, c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || String(c.id)); }
  return [...seen].map(([id, name]) => ({ id, name }));
}
async function discord(text, png, cfg = config) {
  const url = String(cfg.discordWebhook || '').trim();
  if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(url)) throw new Error('디스코드 웹훅 주소가 없습니다. ⚙ 설정 → 메신저 알림에서 넣으세요');
  const payload = { content: String(text).slice(0, 1900), username: 'ADB 블록 자동화' };
  if (png) {
    const fd = new FormData();
    fd.append('payload_json', JSON.stringify(payload));
    fd.append('files[0]', new Blob([png], { type: 'image/png' }), 'screen.png');
    return check(await fetch(url, { method: 'POST', body: fd }), '디스코드');
  }
  await check(await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }), '디스코드');
}
module.exports = { telegram, telegramChats, discord };
