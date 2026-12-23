// 휴대폰 도우미(lib/helper.dex) 다시 만들기: Android SDK(build-tools, platforms) 와 JDK 가 필요합니다
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const SDK = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const newest = d => fs.readdirSync(d).sort().pop();
const bt = path.join(SDK, 'build-tools', newest(path.join(SDK, 'build-tools')));
const jar = path.join(SDK, 'platforms', newest(path.join(SDK, 'platforms')), 'android.jar');
const dir = path.join(__dirname, 'helper'), out = path.join(dir, 'out');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
execFileSync('javac', ['--release', '8', '-cp', jar, '-d', out, path.join(dir, 'src', 'Helper.java')], { stdio: 'inherit' });
const classes = fs.readdirSync(out).map(f => path.join(out, f));
execFileSync(path.join(bt, process.platform === 'win32' ? 'd8.bat' : 'd8'), ['--min-api', '21', '--output', out, ...classes], { stdio: 'inherit', shell: process.platform === 'win32' });
fs.copyFileSync(path.join(out, 'classes.dex'), path.join(__dirname, '..', 'lib', 'helper.dex'));
fs.rmSync(out, { recursive: true, force: true });
console.log('lib/helper.dex 완료');
