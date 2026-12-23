// 블록 → 코드 생성 검증: node tools/test-blocks.js [실행할 예제이름]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Blockly = require('blockly');
const javascript = require('blockly/javascript');
const ROOT = path.join(__dirname, '..');

const ctx = { Blockly, javascript, window: {}, console };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'blocks.js'), 'utf8'), ctx);

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let ok = true;
const dir = path.join(ROOT, 'examples');
for (const f of fs.readdirSync(dir)) {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), ws);
    const code = ctx.generateCode(ws);
    new AsyncFunction('A', code); // 문법 검사
    console.log('OK  ', f);
    if (process.argv[2] && f.startsWith(process.argv[2])) console.log(code);
  } catch (e) { ok = false; console.log('FAIL', f, e.message); }
}
// 모든 블록 타입 생성 검사
const ws = new Blockly.Workspace();
let n = 0;
for (const cat of ctx.TOOLBOX.contents) {
  for (const item of cat.contents || []) {
    if (item.kind !== 'block') continue;
    try {
      const b = Blockly.serialization.blocks.append({ type: item.type, inputs: item.inputs, extraState: item.extraState }, ws);
      if (b.outputConnection) { javascript.javascriptGenerator.init(ws); javascript.javascriptGenerator.blockToCode(b); }
      n++;
    } catch (e) { ok = false; console.log('BLOCK FAIL', item.type, e.message); }
  }
}
const code = ctx.generateCode(ws);
console.log(`블록 ${n}개 생성 OK`);
process.exit(ok ? 0 : 1);
