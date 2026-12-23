// 예제를 코드로 변환해 실행 중인 서버에서 실행: node tools/run-example.js 08 [serial] [초]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Blockly = require('blockly');
const javascript = require('blockly/javascript');
const ROOT = path.join(__dirname, '..');
const ctx = { Blockly, javascript, console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'blocks.js'), 'utf8'), ctx);

const [prefix, serial = '', sec = '15'] = process.argv.slice(2);
const file = fs.readdirSync(path.join(ROOT, 'examples')).find(f => f.startsWith(prefix));
const ws = new Blockly.Workspace();
Blockly.serialization.workspaces.load(JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', file), 'utf8')), ws);
const code = ctx.generateCode(ws);
console.log('---', file, '---\n' + code);
(async () => {
  const base = 'http://localhost:' + (process.env.PORT || 8787);
  await fetch(base + '/api/run', { method: 'POST', body: JSON.stringify({ code, serial }) });
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), Number(sec) * 1000);
  try {
    const r = await fetch(base + '/api/events', { signal: ctrl.signal });
    const dec = new TextDecoder();
    for await (const chunk of r.body) {
      for (const line of dec.decode(chunk).split('\n')) if (line.startsWith('data: ')) {
        const ev = JSON.parse(line.slice(6));
        if (ev.type === 'log' && ev.time > Date.now() - 60000) console.log(`[${ev.level}] ${ev.msg}`);
        if (ev.type === 'popup') console.log(`[popup] ${ev.title}: ${ev.msg}`);
        if (ev.type === 'status' && !ev.running) { ctrl.abort(); }
      }
    }
  } catch (_) {}
  await fetch(base + '/api/stop', { method: 'POST' });
})();
