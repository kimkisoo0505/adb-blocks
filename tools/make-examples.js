// 예제 프로젝트(JSON) 생성 스크립트: node tools/make-examples.js
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'examples');
fs.mkdirSync(out, { recursive: true });

const T = s => ({ shadow: { type: 'text', fields: { TEXT: s } } });
const N = n => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
const B = (type, fields = {}, inputs = {}) => ({ type, fields, inputs });
// 문장 블록을 next 로 연결
function chain(list) {
  for (let i = list.length - 2; i >= 0; i--) list[i].next = { block: list[i + 1] };
  return list[0];
}
function hat(type, fields, body, x, y) {
  const b = B(type, fields, {}); b.x = x; b.y = y;
  if (body.length) b.inputs.DO = { block: chain(body) };
  return b;
}
const save = (name, blocks) => fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ blocks: { languageVersion: 0, blocks } }, null, 1));

save('01_시작하기', [
  hat('trg_start', {}, [
    B('act_log', {}, { A0: T('안녕하세요! 첫 자동화입니다') }),
    B('act_notify', {}, { A0: T('ADB 자동화'), A1: T('휴대폰에 알림이 왔나요?') }),
    B('act_wait', {}, { A0: N(1) }),
    B('act_popup_pc', {}, { A0: T('완료'), A1: T('휴대폰 알림창을 확인해 보세요') }),
  ], 30, 30),
]);

save('02_앱이_열리면_팝업', [
  hat('trg_app_open', { PKG: 'com.google.android.youtube' }, [
    B('act_notify', {}, { A0: T('⏰ 유튜브 알림'), A1: T('유튜브는 30분만 보기로 해요!') }),
    B('act_log', {}, { A0: T('유튜브 실행 감지') }),
  ], 30, 30),
  hat('trg_app_close', { PKG: 'com.google.android.youtube' }, [
    B('act_log', {}, { A0: T('유튜브 종료 감지') }),
  ], 30, 230),
]);

save('03_어두우면_밝기_낮추기', [
  hat('trg_light', { OP: 'LT', VAL: 10 }, [
    B('act_brightness', {}, { A0: N(20) }),
    B('act_dark', { ON: 'true' }),
    B('act_log', {}, { A0: T('어두운 곳 감지 → 밝기 낮춤 + 다크모드') }),
  ], 30, 30),
  hat('trg_light', { OP: 'GT', VAL: 100 }, [
    B('act_autobright', { ON: 'true' }),
    B('act_dark', { ON: 'false' }),
    B('act_log', {}, { A0: T('밝은 곳 감지 → 자동 밝기') }),
  ], 30, 260),
]);

save('04_배터리_충전_알림', [
  hat('trg_battery', { OP: 'LTE', VAL: 20 }, [
    B('act_notify', {}, { A0: T('🔋 배터리 부족'), A1: T('충전기를 연결하세요') }),
    B('act_popup_pc', {}, { A0: T('배터리 부족'), A1: T('휴대폰 배터리가 20% 이하입니다') }),
  ], 30, 30),
  hat('trg_charging', { STATE: 'on' }, [
    B('act_notify', {}, { A0: T('⚡ 충전 시작'), A1: T('충전기가 연결되었습니다') }),
  ], 30, 230),
  hat('trg_battery', { OP: 'GTE', VAL: 90 }, [
    B('act_notify', {}, { A0: T('충전 완료'), A1: T('배터리 90% 이상, 충전기를 분리해도 됩니다') }),
  ], 30, 400),
]);

save('05_자동_스크롤', [
  hat('trg_start', {}, [
    B('act_launch', {}, { A0: T('com.android.chrome') }),
    B('act_wait', {}, { A0: N(3) }),
    { type: 'controls_repeat_ext', inputs: { TIMES: N(5), DO: { block: chain([
      B('act_swipedir', { DIR: 'UP' }),
      B('act_wait', {}, { A0: N(2) }),
    ]) } } },
    B('act_key', { KEY: 'HOME' }),
  ], 30, 30),
]);

save('06_알림_감지해서_PC로', [
  hat('trg_notification', { TEXT: '' }, [
    B('act_popup_pc', {}, {
      A0: { shadow: { type: 'text', fields: { TEXT: '알림' } }, block: B('trg_event', { K: 'title' }) },
      A1: { shadow: { type: 'text', fields: { TEXT: '' } }, block: B('trg_event', { K: 'value' }) },
    }),
  ], 30, 30),
]);

save('07_매일_아침_루틴', [
  hat('trg_time', { TIME: '07:30' }, [
    B('act_wake'),
    B('act_setting_put', { NS: 'system' }, { A0: T('screen_brightness'), A1: T('200') }),
    B('act_volume', { S: '3' }, { A0: N(8) }),
    B('act_url', {}, { A0: T('https://news.google.com') }),
    B('act_notify', {}, { A0: T('☀ 좋은 아침'), A1: T('오늘도 화이팅!') }),
  ], 30, 30),
]);

save('08_화면_글자_찾아_누르기', [
  hat('trg_start', {}, [
    B('act_stopapp', {}, { A0: T('com.android.settings') }),
    B('act_settings', { PAGE: 'main' }),
    B('act_wait', {}, { A0: N(1.5) }),
    B('act_scroll_tap', { BY: 'text', DIR: 'DOWN', TAP: 'true' }, { A0: T('디스플레이'), A1: N(8) }),
    B('act_wait', {}, { A0: N(2) }),
    B('act_screenshot', {}, { A0: T('display') }),
    B('act_key', { KEY: 'HOME' }),
  ], 30, 30),
]);

save('09_10초마다_상태_기록', [
  hat('trg_interval', { SEC: 10 }, [
    B('act_savefile', { M: 'true' }, {
      A0: T('battery_log.txt'),
      A1: { shadow: { type: 'text', fields: { TEXT: '' } }, block: { type: 'text_join', extraState: { itemCount: 4 }, inputs: {
        ADD0: { block: B('val_clock', { K: 'HHMM' }) },
        ADD1: { block: { type: 'text', fields: { TEXT: '  배터리 ' } } },
        ADD2: { block: B('val_battery') },
        ADD3: { block: { type: 'text', fields: { TEXT: '%' } } },
      } } },
    }),
    B('act_log', {}, { A0: { shadow: { type: 'text', fields: { TEXT: '' } }, block: B('val_foreground') } }),
  ], 30, 30),
]);

save('10_조건문_활용', [
  hat('trg_start', {}, [
    { type: 'controls_if', extraState: { hasElse: true }, inputs: {
      IF0: { block: { type: 'logic_compare', fields: { OP: 'LT' }, inputs: { A: { block: B('val_battery') }, B: { block: { type: 'math_number', fields: { NUM: 50 } } } } } },
      DO0: { block: B('act_notify', {}, { A0: T('배터리'), A1: T('50% 미만입니다') }) },
      ELSE: { block: B('act_notify', {}, { A0: T('배터리'), A1: T('50% 이상, 넉넉해요') }) },
    } },
  ], 30, 30),
]);
// 값 블록을 텍스트 칸에 끼우기
const VB = block => ({ shadow: { type: 'text', fields: { TEXT: '' } }, block });
const join = (...parts) => VB({ type: 'text_join', extraState: { itemCount: parts.length }, inputs: Object.fromEntries(parts.map((p, i) => ['ADD' + i, typeof p === 'string' ? { block: { type: 'text', fields: { TEXT: p } } } : { block: p }])) });

save('11_웹_크롤링_저장', [
  hat('trg_start', {}, [
    B('web_open', { NEW: 'false' }, { A0: T('https://news.ycombinator.com') }),
    B('act_log', {}, { A0: join('페이지: ', B('web_info', { K: 'webTitle' })) }),
    B('save_csv', { M: 'false' }, {
      A0: T('해커뉴스.csv'),
      A1: VB(B('web_rows', {}, { A0: T('.athing'), A1: T('.rank | .titleline > a | .titleline > a@href') })),
      A2: T('순위, 제목, 링크'),
    }),
    B('web_click_text', {}, { A0: T('More') }),
    B('web_nav', { M: 'load' }),
    B('save_csv', { M: 'true' }, {
      A0: T('해커뉴스.csv'),
      A1: VB(B('web_rows', {}, { A0: T('.athing'), A1: T('.rank | .titleline > a | .titleline > a@href') })),
      A2: T('순위, 제목, 링크'),
    }),
    B('act_popup_pc', {}, { A0: T('크롤링 완료'), A1: T('crawl 폴더의 해커뉴스.csv 를 열어 보세요 (1~2페이지)') }),
  ], 30, 30),
]);

save('12_웹페이지_분석', [
  hat('trg_start', {}, [
    B('web_open', { NEW: 'false' }, { A0: T('https://ko.m.wikipedia.org/wiki/안드로이드_(운영_체제)') }),
    B('save_json', {}, { A0: T('페이지_분석.json'), A1: VB(B('web_analyze')) }),
    B('act_log', {}, { A0: join('첫 문단: ', B('web_get', {}, { A0: T('#mw-content-text p:not(.mw-empty-elt)') })) }),
    B('save_csv', { M: 'false' }, { A0: T('위키_링크.csv'), A1: VB(B('web_rows', {}, { A0: T('#mw-content-text p a'), A1: T('@text | @href') })), A2: T('글자, 주소') }),
  ], 30, 30),
]);

save('13_웹_글자_감시', [
  hat('trg_web_text', { TEXT: '재입고' }, [
    B('act_notify', {}, { A0: T('🛒 재입고 알림'), A1: join(B('trg_event', { K: 'title' })) }),
    B('act_popup_pc', {}, { A0: T('재입고!'), A1: join(B('trg_event', { K: 'value' })) }),
  ], 30, 30),
]);
// 14: 이미지 찾기 + 다시 시도 + 오류 처리
const stmts = list => ({ block: chain(list) });
save('14_이미지_찾아_누르기_재시도', [
  hat('trg_start', {}, [
    B('act_strict', { ON: 'true' }),
    { type: 'flow_try', inputs: {
      DO: stmts([
        { type: 'flow_retry', inputs: { TIMES: N(3), SEC: N(2), DO: stmts([
          B('act_key', { KEY: 'HOME' }),
          B('act_wait', {}, { A0: N(1) }),
          B('img_tap', { TH: '80' }, { A0: T('버튼1') }),
        ]) } },
        B('act_log', {}, { A0: T('✅ 이미지를 찾아 눌렀습니다') }),
      ]),
      CATCH: stmts([
        B('act_popup_pc', {}, { A0: T('실패'), A1: VB({ type: 'val_error' }) }),
      ]),
    } },
  ], 30, 30),
]);
// 15: 매일 아침 휴대폰 상태를 텔레그램으로 (⏰ 예약과 함께)
save('15_텔레그램_상태_보고', [
  hat('trg_start', {}, [
    B('msg_telegram', { P: 'true' }, { A0: join('🔋 배터리 ', B('val_battery'), '% · 와이파이 ', B('val_wifi')) }),
  ], 30, 30),
]);
console.log('examples 생성 완료:', fs.readdirSync(out).join(', '));
