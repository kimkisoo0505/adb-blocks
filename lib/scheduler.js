// 예약 실행: 저장해 둔 블록 코드를 프로그램 시작 시 / 매일 정해진 시각 / N분마다 자동 실행
'use strict';
const fs = require('fs');
const path = require('path');
const { DATA, devices } = require('./adb');
const engine = require('./engine');

const FILE = path.join(DATA, 'schedules.json');
let jobs = [];
try { jobs = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { jobs = []; }
const save = () => fs.writeFileSync(FILE, JSON.stringify(jobs, null, 1));
const pub = j => ({ ...j, code: undefined, hasCode: !!j.code, running: engine.listRuns().some(r => r.id.startsWith('sch:' + j.id + ':')) });

function list() { return jobs.map(pub); }
function upsert(j) {
  const cur = jobs.find(x => x.id === j.id);
  const clean = {
    id: cur ? cur.id : Date.now().toString(36),
    name: String(j.name || '예약').slice(0, 60),
    project: String(j.project || ''),
    code: j.code !== undefined ? String(j.code) : cur ? cur.code : '',
    serial: String(j.serial || ''),          // '' = 첫 번째 기기, '*' = 연결된 모든 기기
    type: ['startup', 'daily', 'interval'].includes(j.type) ? j.type : 'daily',
    time: /^\d{1,2}:\d{2}$/.test(j.time || '') ? j.time.padStart(5, '0') : '07:00',
    days: Array.isArray(j.days) && j.days.length ? j.days.map(Number) : [0, 1, 2, 3, 4, 5, 6],
    minutes: Math.max(1, Number(j.minutes) || 30),
    enabled: j.enabled !== false,
    lastRun: cur ? cur.lastRun : 0,
  };
  if (!clean.code) throw new Error('실행할 블록 코드가 없습니다');
  if (cur) Object.assign(cur, clean); else jobs.push(clean);
  save();
  return pub(clean);
}
function remove(id) { stopJob(id); jobs = jobs.filter(j => j.id !== id); save(); }

async function runJob(j, why) {
  let serials = [j.serial];
  if (j.serial === '*' || !j.serial) {
    const list = (await devices()).filter(d => d.state === 'device').map(d => d.serial);
    serials = j.serial === '*' ? list : list.slice(0, 1);
  }
  if (!serials.length || !serials[0]) { engine.log('warn', `⏰ 예약 "${j.name}": 연결된 기기가 없어 건너뜀`); return 0; }
  j.lastRun = Date.now(); save();
  engine.log('info', `⏰ 예약 실행: ${j.name} (${why}) → 기기 ${serials.length}대`);
  for (const s of serials) engine.runProgram(j.code, s, { id: `sch:${j.id}:${s}`, name: '⏰ ' + j.name });
  return serials.length;
}
function stopJob(id) { for (const r of engine.listRuns()) if (r.id.startsWith('sch:' + id + ':')) engine.stopProgram(r.id); }

let timer = null;
function tick() {
  const now = new Date(), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  for (const j of jobs) {
    if (!j.enabled) continue;
    if (j.type === 'daily' && hm === j.time && j.days.includes(now.getDay()) && Date.now() - j.lastRun > 61000) runJob(j, '매일 ' + j.time).catch(e => engine.log('error', e.message));
    if (j.type === 'interval' && Date.now() - j.lastRun >= j.minutes * 60000) runJob(j, j.minutes + '분마다').catch(e => engine.log('error', e.message));
  }
}
function start() {
  if (timer) return;
  for (const j of jobs) if (j.enabled && j.type === 'startup') runJob(j, '프로그램 시작').catch(e => engine.log('error', e.message));
  // interval 은 시작 직후 한 번에 몰리지 않게 지금부터 계산
  for (const j of jobs) if (j.type === 'interval' && !j.lastRun) j.lastRun = Date.now();
  timer = setInterval(tick, 15000);
  timer.unref && timer.unref();
}
module.exports = { list, upsert, remove, runJob: id => { const j = jobs.find(x => x.id === id); if (!j) throw new Error('예약 없음'); return runJob(j, '지금 실행'); }, stopJob, start };
