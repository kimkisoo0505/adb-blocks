// 블록 정의 + 코드 생성기 + 도구상자
'use strict';
(function () {
  const G = javascript.javascriptGenerator;
  const O = javascript.Order;
  const defs = [];
  const toolbox = {};      // category -> [blockXml json]
  const q = s => JSON.stringify(String(s));
  const V = (b, name, def = "''") => G.valueToCode(b, name, O.NONE) || def;
  const F = (b, name) => b.getFieldValue(name);
  const body = b => G.statementToCode(b, 'DO');

  const COLORS = { trigger: '#e8590c', popup: '#d6336c', app: '#7048e8', input: '#1c7ed6', ui: '#0c8599', screen: '#f08c00', net: '#2f9e44', phone: '#c2255c', info: '#5c7cfa', web: '#1098ad', sys: '#495057', flow: '#868e96' };

  const S = {
    num: n => ({ shadow: { type: 'math_number', fields: { NUM: n } } }),
    txt: t => ({ shadow: { type: 'text', fields: { TEXT: t } } }),
    bool: v => ({ shadow: { type: 'logic_boolean', fields: { BOOL: v ? 'TRUE' : 'FALSE' } } }),
  };

  // msg 의 %1.. 순서대로 args 지정. args 원소: ['N', 숫자기본] 값입력 숫자, ['T','기본'] 값입력 텍스트,
  // ['B'] 값입력 불린, ['f', 'NAME', '기본'] 텍스트필드, ['n', 'NAME', 기본] 숫자필드, ['d', 'NAME', [[라벨,값]..]] 드롭다운
  function block(cat, type, msg, args, kind, gen, tooltip) {
    const args0 = [], inputs = {};
    let i = 0;
    for (const a of args) {
      const name = a[1] && typeof a[1] === 'string' && a[0].length === 1 && 'fnd'.includes(a[0]) ? a[1] : 'A' + (i++);
      if (a[0] === 'N') { args0.push({ type: 'input_value', name, check: ['Number', 'String'] }); inputs[name] = S.num(a[1]); }
      else if (a[0] === 'T') { args0.push({ type: 'input_value', name }); inputs[name] = S.txt(a[1] === undefined ? '' : a[1]); }
      else if (a[0] === 'B') { args0.push({ type: 'input_value', name, check: 'Boolean' }); if (a[1] !== undefined) inputs[name] = S.bool(a[1]); }
      else if (a[0] === 'f') args0.push({ type: 'field_input', name: a[1], text: a[2] });
      else if (a[0] === 'n') args0.push({ type: 'field_number', name: a[1], value: a[2] });
      else if (a[0] === 'd') args0.push({ type: 'field_dropdown', name: a[1], options: a[2] });
    }
    const d = { type, message0: msg, args0, colour: COLORS[cat] || '#666', tooltip: tooltip || '', inputsInline: true };
    if (kind === 'hat') {
      d.message1 = '%1'; d.args1 = [{ type: 'input_statement', name: 'DO' }];
      d.inputsInline = true; d.hat = 'cap';
    } else if (kind === 'stmt') { d.previousStatement = null; d.nextStatement = null; }
    else if (kind === 'num') d.output = 'Number';
    else if (kind === 'str') d.output = 'String';
    else if (kind === 'bool') d.output = 'Boolean';
    else if (kind === 'any') d.output = null;
    defs.push(d);
    G.forBlock[type] = gen;
    (toolbox[cat] = toolbox[cat] || []).push({ kind: 'block', type, inputs: Object.keys(inputs).length ? inputs : undefined });
  }
  const label = (cat, text) => (toolbox[cat] = toolbox[cat] || []).push({ kind: 'label', text });

  const stmt = code => code + '\n';
  const val = code => [code, O.AWAIT !== undefined ? O.AWAIT : O.ATOMIC];
  const par = code => ['(' + code + ')', O.ATOMIC];
  const OPS = [['<', 'LT'], ['≤', 'LTE'], ['>', 'GT'], ['≥', 'GTE'], ['=', 'EQ'], ['≠', 'NEQ']];
  const ON_OFF = [['켜기', 'true'], ['끄기', 'false']];
  const hat = (type, params) => (b, g) => `A.on('${type}', ${params ? params(b) : '{}'}, async () => {\n${body(b)}});\n`;

  // =============== 트리거 ===============
  label('trigger', '⚡ 기본');
  block('trigger', 'trg_start', '▶ 프로그램 시작할 때', [], 'hat', hat('start'), '실행 버튼을 누르면 한 번 실행됩니다');
  block('trigger', 'trg_interval', '⏱ %1 초마다', [['n', 'SEC', 10]], 'hat', hat('interval', b => `{sec: ${F(b, 'SEC')}}`));
  block('trigger', 'trg_time', '🕒 매일 %1 시각이 되면 (HH:MM)', [['f', 'TIME', '07:30']], 'hat', hat('time', b => `{time: ${q(F(b, 'TIME'))}}`));
  block('trigger', 'trg_condition', '❓ 조건 %1 이(가) 참이 될 때', [['B']], 'hat', (b) => `A.on('condition', {fn: async () => (${V(b, 'A0', 'false')})}, async () => {\n${body(b)}});\n`, '조건을 주기적으로 확인하여 거짓→참 이 될 때 실행');
  label('trigger', '📱 앱');
  block('trigger', 'trg_app_open', '앱 %1 이(가) 실행되었을 때', [['f', 'PKG', 'com.android.chrome']], 'hat', hat('app_open', b => `{pkg: ${q(F(b, 'PKG'))}}`), '해당 앱이 화면 맨 앞에 나타나면 실행');
  block('trigger', 'trg_app_close', '앱 %1 에서 나갔을 때', [['f', 'PKG', 'com.android.chrome']], 'hat', hat('app_close', b => `{pkg: ${q(F(b, 'PKG'))}}`));
  block('trigger', 'trg_app_change', '앞 화면의 앱이 바뀔 때', [], 'hat', hat('app_change'), '트리거 값: 새 앱 패키지, 이전 앱');
  label('trigger', '🖥 화면 / 밝기');
  block('trigger', 'trg_screen', '화면이 %1 때', [['d', 'STATE', [['켜졌을', 'on'], ['꺼졌을', 'off']]]], 'hat', hat('screen', b => `{state: '${F(b, 'STATE')}'}`));
  block('trigger', 'trg_unlock', '잠금이 해제되었을 때', [], 'hat', hat('unlock'));
  block('trigger', 'trg_light', '💡 주변 밝기(조도 lux) %1 %2 일 때', [['d', 'OP', OPS], ['n', 'VAL', 10]], 'hat', hat('light', b => `{op: '${F(b, 'OP')}', value: ${F(b, 'VAL')}}`), '조도 센서 값(lux). 어두운 곳 < 10, 실내 100~500, 햇빛 > 1000');
  block('trigger', 'trg_brightness', '화면 밝기 설정 %1 %2 일 때 (0~255)', [['d', 'OP', OPS], ['n', 'VAL', 50]], 'hat', hat('brightness', b => `{op: '${F(b, 'OP')}', value: ${F(b, 'VAL')}}`));
  block('trigger', 'trg_screen_luma', '화면 내용 평균 밝기 %1 %2 일 때 (0~255)', [['d', 'OP', OPS], ['n', 'VAL', 128]], 'hat', hat('screen_luma', b => `{op: '${F(b, 'OP')}', value: ${F(b, 'VAL')}}`), '스크린샷을 분석해 화면이 밝은지/어두운지 판단');
  block('trigger', 'trg_orientation', '화면이 %1 방향이 되면', [['d', 'STATE', [['가로', 'landscape'], ['세로', 'portrait']]]], 'hat', hat('orientation', b => `{state: '${F(b, 'STATE')}'}`));
  block('trigger', 'trg_screen_text', '화면에 글자 %1 이(가) 나타나면', [['f', 'TEXT', '확인']], 'hat', hat('screen_text', b => `{text: ${q(F(b, 'TEXT'))}}`), '트리거 값 x, y 로 그 글자 위치를 알 수 있습니다');
  block('trigger', 'trg_pixel', '화면 좌표 x %1 y %2 의 색이 %3 (허용오차 %4) 일 때', [['n', 'X', 100], ['n', 'Y', 200], ['f', 'COLOR', '#ffffff'], ['n', 'TOL', 20]], 'hat', hat('pixel', b => `{x: ${F(b, 'X')}, y: ${F(b, 'Y')}, color: ${q(F(b, 'COLOR'))}, tol: ${F(b, 'TOL')}}`));
  block('trigger', 'trg_ocr_text', '🔤 화면 글자 인식(OCR)으로 %1 이(가) 보이면', [['f', 'TEXT', '승리']], 'hat', hat('ocr_text', b => `{text: ${q(F(b, 'TEXT'))}}`), '스크린샷 글자 인식으로 확인 (약 3초마다). 게임·이미지 속 글자도 됩니다. 트리거 값 x, y = 글자 위치');
  block('trigger', 'trg_web_text', '🌐 크롬 페이지에 글자 %1 이(가) 나타나면', [['f', 'TEXT', '재입고']], 'hat', hat('web_text', b => `{text: ${q(F(b, 'TEXT'))}}`), '휴대폰 크롬이 앞 화면일 때 페이지 내용을 확인합니다. 트리거 값: 페이지 주소, 제목');
  block('trigger', 'trg_image', '🖼 화면에 이미지 %1 이(가) 보이면 (일치도 %2)', [['f', 'NAME', '버튼'], ['d', 'TH', [['보통 (80%)', '80'], ['느슨 (70%)', '70'], ['엄격 (90%)', '90'], ['아주 엄격 (95%)', '95']]]], 'hat', hat('image', b => `{name: ${q(F(b, 'NAME'))}, th: ${F(b, 'TH')}}`), '화면 탭의 ✂ 이미지 잘라내기로 저장한 그림이 화면에 나타나면 실행 (약 2초마다). 트리거 값 x, y = 그림 가운데');
  label('trigger', '🔋 상태');
  block('trigger', 'trg_battery', '배터리 %1 %2 % 일 때', [['d', 'OP', OPS], ['n', 'VAL', 20]], 'hat', hat('battery', b => `{op: '${F(b, 'OP')}', value: ${F(b, 'VAL')}}`));
  block('trigger', 'trg_charging', '충전기가 %1 때', [['d', 'STATE', [['연결되었을', 'on'], ['분리되었을', 'off']]]], 'hat', hat('charging', b => `{state: '${F(b, 'STATE')}'}`));
  block('trigger', 'trg_wifi', '와이파이가 %1 때', [['d', 'STATE', [['연결되었을', 'on'], ['끊겼을', 'off']]]], 'hat', hat('wifi', b => `{state: '${F(b, 'STATE')}'}`));
  block('trigger', 'trg_volume', '미디어 볼륨 %1 %2 일 때', [['d', 'OP', OPS], ['n', 'VAL', 10]], 'hat', hat('volume', b => `{stream: 3, op: '${F(b, 'OP')}', value: ${F(b, 'VAL')}}`));
  block('trigger', 'trg_call', '전화가 %1 때', [['d', 'STATE', [['걸려올(울릴)', 'ringing'], ['연결되었을', 'offhook'], ['끊겼을', 'idle']]]], 'hat', hat('call', b => `{state: '${F(b, 'STATE')}'}`));
  block('trigger', 'trg_notification', '🔔 새 알림에 %1 이(가) 포함되면 (비우면 모든 알림)', [['f', 'TEXT', '']], 'hat', hat('notification', b => `{text: ${q(F(b, 'TEXT'))}}`), '트리거 값: 알림 내용 / 제목 / 앱');
  block('trigger', 'trg_logcat', '로그캣에 %1 이(가) 찍히면', [['f', 'TEXT', 'ActivityManager: Start']], 'hat', hat('logcat', b => `{text: ${q(F(b, 'TEXT'))}}`), '고급: 시스템 로그 실시간 감시');
  block('trigger', 'trg_device', 'USB/무선 기기가 %1 때', [['d', 'STATE', [['연결되었을', 'connected'], ['끊겼을', 'disconnected']]]], 'hat', hat('device', b => `{state: '${F(b, 'STATE')}'}`));
  label('trigger', '트리거 정보');
  block('trigger', 'trg_event', '트리거 값 %1', [['d', 'K', [['값', 'value'], ['알림 제목', 'title'], ['앱 패키지', 'pkg'], ['이전 앱', 'from'], ['화면 x', 'x'], ['화면 y', 'y'], ['페이지 제목', 'title']]]], 'any', b => [`A.ev('${F(b, 'K')}')`, O.FUNCTION_CALL]);

  // =============== 팝업 / 알림 ===============
  block('popup', 'act_notify', '📱 휴대폰 알림 띄우기 제목 %1 내용 %2', [['T', 'ADB 자동화'], ['T', '안녕하세요!']], 'stmt', b => stmt(`await A.notify(${V(b, 'A0')}, ${V(b, 'A1')});`), '휴대폰 상단 알림창에 알림을 띄웁니다 (Android 10+)');
  block('popup', 'act_popup_pc', '💻 PC 화면에 팝업 제목 %1 내용 %2', [['T', '알림'], ['T', '작업 완료']], 'stmt', b => stmt(`await A.popupPC(${V(b, 'A0')}, ${V(b, 'A1')});`));
  block('popup', 'act_popup_phone', '📱 휴대폰 전체화면 메시지 %1', [['T', '물 마실 시간!']], 'stmt', b => stmt(`await A.toastBrowser(${V(b, 'A0')});`), '휴대폰 브라우저로 큰 글씨 메시지를 띄웁니다');
  block('popup', 'act_vibrate', '진동 %1 ms', [['N', 500]], 'stmt', b => stmt(`await A.vibrate(${V(b, 'A0', 500)});`));
  block('popup', 'act_log', '📝 로그 출력 %1', [['T', '메시지']], 'stmt', b => stmt(`await A.log(${V(b, 'A0')});`));
  label('popup', '📨 메신저로 보내기');
  block('popup', 'msg_telegram', '✈ 텔레그램으로 %1 보내기 %2', [['T', '작업 완료!'], ['d', 'P', [['', 'false'], ['+ 화면 캡처', 'true']]]], 'stmt', b => stmt(`await A.telegram(${V(b, 'A0')}, ${F(b, 'P')});`), '⚙ 설정 → 메신저 알림에서 봇 토큰과 채팅 ID 를 먼저 넣으세요. 화면 캡처를 붙이면 휴대폰 화면 사진도 함께 보냅니다');
  block('popup', 'msg_discord', '💬 디스코드로 %1 보내기 %2', [['T', '작업 완료!'], ['d', 'P', [['', 'false'], ['+ 화면 캡처', 'true']]]], 'stmt', b => stmt(`await A.discord(${V(b, 'A0')}, ${F(b, 'P')});`), '⚙ 설정 → 메신저 알림에서 디스코드 웹훅 주소를 먼저 넣으세요');

  // =============== 앱 ===============
  block('app', 'act_launch', '앱 열기 %1', [['T', 'com.android.chrome']], 'stmt', b => stmt(`await A.launchApp(${V(b, 'A0')});`), '패키지 이름으로 앱 실행 (오른쪽 "앱 목록" 탭 참고)');
  block('app', 'act_stopapp', '앱 강제 종료 %1', [['T', 'com.android.chrome']], 'stmt', b => stmt(`await A.stopApp(${V(b, 'A0')});`));
  block('app', 'act_restartapp', '앱 재시작 %1', [['T', 'com.android.chrome']], 'stmt', b => stmt(`await A.restartApp(${V(b, 'A0')});`));
  block('app', 'act_url', '인터넷 주소 열기 %1', [['T', 'https://www.google.com']], 'stmt', b => stmt(`await A.openUrl(${V(b, 'A0')});`));
  block('app', 'act_settings', '설정 화면 열기 %1', [['d', 'PAGE', [['설정 메인', 'main'], ['와이파이', 'wifi'], ['블루투스', 'bluetooth'], ['디스플레이', 'display'], ['소리', 'sound'], ['배터리', 'battery'], ['애플리케이션', 'apps'], ['위치', 'location'], ['보안', 'security'], ['개발자 옵션', 'developer'], ['비행기 모드', 'airplane'], ['날짜/시간', 'date'], ['접근성', 'accessibility'], ['알림', 'notification'], ['저장공간', 'storage'], ['NFC', 'nfc'], ['휴대전화 정보', 'about']]]], 'stmt', b => stmt(`await A.openSettings('${F(b, 'PAGE')}');`));
  block('app', 'act_activity', '액티비티 실행 %1', [['T', 'com.android.settings/.Settings']], 'stmt', b => stmt(`await A.startActivity(${V(b, 'A0')});`), '패키지/액티비티 형식');
  block('app', 'act_intent', '인텐트 보내기 action %1 data %2 추가옵션 %3', [['T', 'android.intent.action.VIEW'], ['T', 'geo:37.5665,126.9780'], ['T', '']], 'stmt', b => stmt(`await A.intent(${V(b, 'A0')}, ${V(b, 'A1')}, ${V(b, 'A2')});`));
  block('app', 'act_broadcast', '브로드캐스트 보내기 action %1 옵션 %2', [['T', 'android.intent.action.MY_ACTION'], ['T', '']], 'stmt', b => stmt(`await A.broadcast(${V(b, 'A0')}, ${V(b, 'A1')});`));
  block('app', 'act_install', 'APK 설치 (PC 파일 경로) %1', [['T', 'C:\\app.apk']], 'stmt', b => stmt(`await A.installApk(${V(b, 'A0')});`));
  block('app', 'act_uninstall', '앱 삭제 %1', [['T', 'com.example.app']], 'stmt', b => stmt(`await A.uninstall(${V(b, 'A0')});`));
  block('app', 'act_clear', '앱 데이터 초기화 %1', [['T', 'com.example.app']], 'stmt', b => stmt(`await A.clearData(${V(b, 'A0')});`));
  block('app', 'act_clear_cache', '앱 캐시 삭제 %1', [['T', 'com.android.chrome']], 'stmt', b => stmt(`await A.clearCache(${V(b, 'A0')});`), '앱의 캐시만 지웁니다 (로그인·설정은 그대로). Android 14 미만은 외부 저장소 캐시만');
  block('app', 'act_trim_caches', '모든 앱 캐시 정리', [], 'stmt', b => stmt('await A.trimCaches();'), '휴대폰의 모든 앱 캐시를 비워 저장 공간을 확보합니다');
  block('app', 'act_enable', '앱 %1 %2', [['T', 'com.example.app'], ['d', 'ON', [['사용', 'true'], ['사용 중지', 'false']]]], 'stmt', b => stmt(`await A.enableApp(${V(b, 'A0')}, ${F(b, 'ON')});`));
  block('app', 'act_grant', '앱 %1 권한 %2 %3', [['T', 'com.example.app'], ['T', 'android.permission.CAMERA'], ['d', 'ON', [['허용', 'true'], ['거부', 'false']]]], 'stmt', b => stmt(`await A.grant(${V(b, 'A0')}, ${V(b, 'A1')}, ${F(b, 'ON')});`));
  block('app', 'val_app_installed', '앱 %1 이(가) 설치되어 있는가?', [['T', 'com.android.chrome']], 'bool', b => val(`(await A.appInstalled(${V(b, 'A0')}))`));
  block('app', 'val_app_running', '앱 %1 이(가) 실행 중인가?', [['T', 'com.android.chrome']], 'bool', b => val(`(await A.appRunning(${V(b, 'A0')}))`));
  block('app', 'val_foreground', '현재 앞 화면 앱', [], 'str', b => val('(await A.foreground())'));
  block('app', 'val_activity', '현재 액티비티', [], 'str', b => val('(await A.activity())'));

  // =============== 터치 / 입력 ===============
  block('input', 'act_tap', '👆 탭 x %1 y %2', [['N', 540], ['N', 1200]], 'stmt', b => stmt(`await A.tap(${V(b, 'A0', 0)}, ${V(b, 'A1', 0)});`), '오른쪽 화면 미리보기를 클릭하면 좌표를 알 수 있습니다');
  block('input', 'act_dtap', '두 번 탭 x %1 y %2', [['N', 540], ['N', 1200]], 'stmt', b => stmt(`await A.doubleTap(${V(b, 'A0', 0)}, ${V(b, 'A1', 0)});`));
  block('input', 'act_longpress', '길게 누르기 x %1 y %2 시간 %3 ms', [['N', 540], ['N', 1200], ['N', 1000]], 'stmt', b => stmt(`await A.longPress(${V(b, 'A0', 0)}, ${V(b, 'A1', 0)}, ${V(b, 'A2', 1000)});`));
  block('input', 'act_swipe', '스와이프 (%1, %2) → (%3, %4) %5 ms', [['N', 540], ['N', 1600], ['N', 540], ['N', 600], ['N', 300]], 'stmt', b => stmt(`await A.swipe(${V(b, 'A0', 0)}, ${V(b, 'A1', 0)}, ${V(b, 'A2', 0)}, ${V(b, 'A3', 0)}, ${V(b, 'A4', 300)});`));
  block('input', 'act_swipedir', '화면 %1 쓸기', [['d', 'DIR', [['위로', 'UP'], ['아래로', 'DOWN'], ['왼쪽으로', 'LEFT'], ['오른쪽으로', 'RIGHT']]]], 'stmt', b => stmt(`await A.swipeDir('${F(b, 'DIR')}');`));
  block('input', 'act_text', '⌨ 글자 입력 %1', [['T', 'hello']], 'stmt', b => stmt(`await A.text(${V(b, 'A0')});`), '영문·숫자·한글 모두 됩니다 (한글은 Android 7+, 클립보드 붙여넣기 방식). 입력칸을 먼저 눌러 두세요');
  block('input', 'act_key', '버튼 누르기 %1', [['d', 'KEY', [['홈', 'HOME'], ['뒤로', 'BACK'], ['최근 앱', 'APP_SWITCH'], ['전원', 'POWER'], ['볼륨 +', 'VOLUME_UP'], ['볼륨 -', 'VOLUME_DOWN'], ['음소거', 'VOLUME_MUTE'], ['엔터', 'ENTER'], ['지우기(백스페이스)', 'DEL'], ['탭', 'TAB'], ['스페이스', 'SPACE'], ['메뉴', 'MENU'], ['검색', 'SEARCH'], ['카메라', 'CAMERA'], ['알림창 열기', 'NOTIFICATION'], ['스크린샷', 'SCREENSHOT'], ['어시스턴트', 'ASSIST'], ['밝기 +', 'BRIGHTNESS_UP'], ['밝기 -', 'BRIGHTNESS_DOWN'], ['방향키 위', 'DPAD_UP'], ['방향키 아래', 'DPAD_DOWN'], ['방향키 왼쪽', 'DPAD_LEFT'], ['방향키 오른쪽', 'DPAD_RIGHT'], ['붙여넣기', 'PASTE'], ['복사', 'COPY'], ['ESC', 'ESCAPE']]]], 'stmt', b => stmt(`await A.key('${F(b, 'KEY')}');`));
  block('input', 'act_keylong', '버튼 길게 누르기 %1', [['d', 'KEY', [['전원', 'POWER'], ['홈', 'HOME'], ['뒤로', 'BACK']]]], 'stmt', b => stmt(`await A.keyLong('${F(b, 'KEY')}');`));
  block('input', 'act_keycode', '키코드 보내기 %1', [['N', 66]], 'stmt', b => stmt(`await A.key(${V(b, 'A0', 0)});`), 'Android KeyEvent 숫자 코드');
  block('input', 'act_notif_panel', '%1', [['d', 'M', [['알림창 내리기', 'cmd statusbar expand-notifications'], ['빠른 설정 내리기', 'cmd statusbar expand-settings'], ['상단바 닫기', 'cmd statusbar collapse']]]], 'stmt', b => stmt(`await A.shell(${q(F(b, 'M'))});`));
  label('input', '📋 클립보드');
  block('input', 'act_clip_set', '📋 휴대폰 클립보드에 %1 복사', [['T', '복사할 글자']], 'stmt', b => stmt(`await A.clipSet(${V(b, 'A0')});`), '한글도 됩니다. 붙여넣기 블록이나 휴대폰에서 길게 눌러 붙여넣기');
  block('input', 'val_clip_get', '📋 휴대폰 클립보드 글자', [], 'str', b => val('(await A.clipGet())'), '휴대폰에서 복사한 글자를 읽어 옵니다');
  block('input', 'act_paste', '📋 붙여넣기 (입력칸에)', [], 'stmt', b => stmt('await A.paste();'), '지금 커서가 있는 입력칸에 클립보드 내용을 붙여넣습니다 (Android 7+)');

  // =============== 화면 요소 (UI 자동화) ===============
  const BY = [['글자', 'text'], ['리소스 ID', 'id'], ['설명(content-desc)', 'desc'], ['아무거나', 'any']];
  block('ui', 'act_tap_el', '🔍 %1 이(가) %2 인 요소 탭', [['d', 'BY', BY], ['T', '확인']], 'stmt', b => stmt(`await A.tapElement('${F(b, 'BY')}', ${V(b, 'A0')});`), '화면을 분석해 해당 글자/ID 를 찾아 누릅니다');
  block('ui', 'act_wait_el', '%1 이(가) %2 인 요소가 나타날 때까지 최대 %3 초 기다리기', [['d', 'BY', BY], ['T', '확인'], ['N', 10]], 'stmt', b => stmt(`await A.waitElement('${F(b, 'BY')}', ${V(b, 'A0')}, ${V(b, 'A1', 10)});`));
  block('ui', 'act_scroll_tap', '%1 %2 이(가) 보일 때까지 %3 스크롤(최대 %4 회) 후 %5', [['d', 'BY', BY], ['T', '디스플레이'], ['d', 'DIR', [['아래로', 'DOWN'], ['위로', 'UP']]], ['N', 10], ['d', 'TAP', [['탭하기', 'true'], ['멈추기', 'false']]]], 'stmt', b => stmt(`await A.scrollFind('${F(b, 'BY')}', ${V(b, 'A0')}, ${V(b, 'A1', 10)}, '${F(b, 'DIR')}', ${F(b, 'TAP')});`), '목록에서 항목이 나올 때까지 스크롤합니다');
  block('ui', 'val_el_exists', '화면에 %1 %2 이(가) 있는가?', [['d', 'BY', BY], ['T', '확인']], 'bool', b => val(`(await A.elementExists('${F(b, 'BY')}', ${V(b, 'A0')}))`));
  block('ui', 'val_wait_el', '%1 %2 이(가) %3 초 안에 나타나는가?', [['d', 'BY', BY], ['T', '확인'], ['N', 10]], 'bool', b => val(`(await A.waitElement('${F(b, 'BY')}', ${V(b, 'A0')}, ${V(b, 'A1', 10)}))`));
  block('ui', 'val_el_text', '%1 %2 요소의 글자', [['d', 'BY', BY], ['T', 'com.example:id/title']], 'str', b => val(`(await A.elementText('${F(b, 'BY')}', ${V(b, 'A0')}))`));
  block('ui', 'val_screen_text', '화면의 모든 글자', [], 'str', b => val('(await A.screenText())'));
  block('ui', 'val_pixel', '화면 좌표 x %1 y %2 의 색 (#rrggbb)', [['N', 100], ['N', 200]], 'str', b => val(`(await A.pixel(${V(b, 'A0', 0)}, ${V(b, 'A1', 0)}))`));
  block('ui', 'val_color_near', '색 %1 이(가) %2 와 비슷한가? 오차 %3', [['T', '#ffffff'], ['T', '#fefefe'], ['N', 20]], 'bool', b => [`A.colorNear(${V(b, 'A0')}, ${V(b, 'A1')}, ${V(b, 'A2', 20)})`, O.FUNCTION_CALL]);
  label('ui', '🔤 글자 인식 (OCR)');
  block('ui', 'ocr_tap', '🔤 화면에서 글자 %1 을(를) 인식해서 누르기', [['T', '확인']], 'stmt', b => stmt(`await A.ocrTap(${V(b, 'A0')});`), '스크린샷의 글자를 인식(OCR)해 그 위치를 누릅니다. 화면 요소로 못 찾는 게임·이미지·영상 속 글자도 됩니다');
  block('ui', 'ocr_find', '🔤 화면에 글자 %1 이(가) 보이는가 (OCR)', [['T', '완료']], 'bool', b => val(`(await A.ocrFind(${V(b, 'A0')}))`), '찾으면 "찾은 글자 위치" 블록으로 좌표를 꺼낼 수 있습니다');
  block('ui', 'ocr_wait', '🔤 글자 %1 이(가) 보일 때까지 최대 %2 초 기다리기 (OCR)', [['T', '완료'], ['N', 10]], 'stmt', b => stmt(`await A.ocrWait(${V(b, 'A0')}, ${V(b, 'A1', 10)});`));
  block('ui', 'ocr_pos', '🔤 찾은 글자 위치 %1', [['d', 'K', [['x', 'x'], ['y', 'y'], ['글자', 'text']]]], 'any', b => [`A.ocrPos('${F(b, 'K')}')`, O.FUNCTION_CALL], '마지막으로 찾은(보이는가/누르기/기다리기) 글자의 가운데 좌표');
  block('ui', 'ocr_read', '🔤 화면 글자 모두 읽기 (OCR) 영역 x %1 y %2 너비 %3 높이 %4', [['N', 0], ['N', 0], ['N', 0], ['N', 0]], 'str', b => val(`(await A.ocrRead(${V(b, 'A0', 0)}, ${V(b, 'A1', 0)}, ${V(b, 'A2', 0)}, ${V(b, 'A3', 0)}))`), '너비·높이를 0 으로 두면 화면 전체. 화면 탭에서 "🔤 글자 인식"으로 위치를 확인할 수 있습니다');
  block('ui', 'ocr_file', '🔤 이미지 파일 %1 의 글자 읽기', [['T', 'screenshots/shot.png']], 'str', b => val(`(await A.ocrFile(${V(b, 'A0')}))`), '문서\\ADB 블록 자동화 기준 경로 또는 전체 경로');
  label('ui', '🖼 이미지 찾기');
  block('ui', 'img_tap', '🖼 화면에서 이미지 %1 을(를) 찾아 누르기 (일치도 %2)', [['T', '버튼'], ['d', 'TH', [['보통 (80%)', '80'], ['느슨 (70%)', '70'], ['엄격 (90%)', '90'], ['아주 엄격 (95%)', '95']]]], 'stmt', b => stmt(`await A.imgTap(${V(b, 'A0')}, ${F(b, 'TH')});`), '화면 탭의 ✂ 이미지 잘라내기로 저장한 그림을 화면에서 찾아 그 가운데를 누릅니다. 위치가 바뀌어도 찾습니다');
  block('ui', 'img_find', '🖼 화면에 이미지 %1 이(가) 보이는가 (일치도 %2)', [['T', '버튼'], ['d', 'TH', [['보통 (80%)', '80'], ['느슨 (70%)', '70'], ['엄격 (90%)', '90'], ['아주 엄격 (95%)', '95']]]], 'bool', b => val(`(await A.imgFind(${V(b, 'A0')}, ${F(b, 'TH')}))`), '찾으면 참. 찾은 위치는 \'찾은 이미지의 x/y\' 블록으로');
  block('ui', 'img_wait', '🖼 이미지 %1 이(가) 보일 때까지 최대 %2 초 기다리기', [['T', '버튼'], ['N', 10]], 'bool', b => val(`(await A.imgWait(${V(b, 'A0')}, ${V(b, 'A1', 10)}, 80))`), '보이면 참, 시간이 지나면 거짓');
  block('ui', 'img_pos', '찾은 이미지의 %1', [['d', 'K', [['x', 'x'], ['y', 'y'], ['일치도(%)', 'score']]]], 'num', b => [`A.imgPos('${F(b, 'K')}')`, O.FUNCTION_CALL], '마지막으로 찾은 이미지의 가운데 좌표');

  // =============== 화면 / 전원 ===============
  block('screen', 'act_wake', '화면 켜기', [], 'stmt', b => stmt('await A.wake();'));
  block('screen', 'act_sleep', '화면 끄기', [], 'stmt', b => stmt('await A.sleepScreen();'));
  block('screen', 'act_unlock', '잠금 해제 (PIN/비밀번호 %1)', [['T', '']], 'stmt', b => stmt(`await A.unlock(${V(b, 'A0')});`), '화면을 켜고 위로 쓸어 올린 뒤 PIN 을 입력합니다. 패턴 잠금은 미지원');
  block('screen', 'act_brightness', '화면 밝기 %1 로 설정 (0~255)', [['N', 128]], 'stmt', b => stmt(`await A.setBrightness(${V(b, 'A0', 128)});`));
  block('screen', 'act_autobright', '자동 밝기 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.autoBrightness(${F(b, 'ON')});`));
  block('screen', 'act_rotation', '화면 회전 %1', [['d', 'M', [['자동', 'AUTO'], ['세로 고정', 'PORTRAIT'], ['가로 고정', 'LANDSCAPE'], ['거꾸로 세로', 'REV_PORTRAIT'], ['거꾸로 가로', 'REV_LANDSCAPE']]]], 'stmt', b => stmt(`await A.rotation('${F(b, 'M')}');`));
  block('screen', 'act_timeout', '화면 꺼짐 시간 %1 초', [['N', 60]], 'stmt', b => stmt(`await A.screenTimeout(${V(b, 'A0', 60)});`));
  block('screen', 'act_stayawake', '충전 중 화면 항상 켜두기 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.stayAwake(${F(b, 'ON')});`));
  block('screen', 'act_dark', '다크 모드 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.darkMode(${F(b, 'ON')});`));
  block('screen', 'act_font', '글자 크기 배율 %1', [['N', 1.0]], 'stmt', b => stmt(`await A.fontScale(${V(b, 'A0', 1)});`));
  block('screen', 'act_density', '화면 DPI %1 (0 = 원래대로)', [['N', 0]], 'stmt', b => stmt(`await A.density(${V(b, 'A0', 0)});`));
  block('screen', 'act_screenshot', '📷 스크린샷 찍어 PC에 저장 (이름 %1)', [['T', 'shot']], 'stmt', b => stmt(`await A.screenshot(${V(b, 'A0')});`), 'screenshots 폴더에 저장');
  block('screen', 'act_record_start', '⏺ 화면 녹화 시작 (이름 %1)', [['T', 'rec']], 'stmt', b => stmt(`await A.recordStart(${V(b, 'A0')});`), '끝낼 때까지 계속 녹화합니다 (3분마다 파일이 나뉨). 프로그램이 끝나면 자동 저장');
  block('screen', 'act_record_stop', '⏹ 화면 녹화 끝내고 PC에 저장', [], 'stmt', b => stmt('await A.recordStop();'), 'recordings 폴더에 mp4 로 저장');
  block('screen', 'val_recording', '녹화 중인가', [], 'bool', b => [`A.recording()`, O.FUNCTION_CALL]);  block('screen', 'act_record', '🎥 화면 녹화 %1 초 → PC에 저장', [['N', 10]], 'stmt', b => stmt(`await A.screenrecord(${V(b, 'A0', 10)});`), 'recordings 폴더에 저장 (최대 180초)');

  // =============== 연결 / 소리 ===============
  block('net', 'act_wifi', '와이파이 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.wifi(${F(b, 'ON')});`));
  block('net', 'act_data', '모바일 데이터 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.mobileData(${F(b, 'ON')});`));
  block('net', 'act_bt', '블루투스 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.bluetooth(${F(b, 'ON')});`));
  block('net', 'act_airplane', '비행기 모드 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.airplane(${F(b, 'ON')});`));
  block('net', 'act_location', '위치(GPS) %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.location(${F(b, 'ON')});`));
  block('net', 'act_nfc', 'NFC %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.nfc(${F(b, 'ON')});`));
  block('net', 'act_dnd', '방해 금지 모드 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`await A.dnd(${F(b, 'ON')});`));
  const STREAMS = [['미디어', '3'], ['벨소리', '2'], ['알림', '5'], ['알람', '4'], ['통화', '0'], ['시스템', '1']];
  block('net', 'act_volume', '%1 볼륨 %2 로 설정', [['d', 'S', STREAMS], ['N', 7]], 'stmt', b => stmt(`await A.setVolume(${F(b, 'S')}, ${V(b, 'A0', 7)});`), '보통 0~15');
  block('net', 'act_ringer', '소리 모드 %1', [['d', 'M', [['소리', 'NORMAL'], ['진동', 'VIBRATE'], ['무음', 'SILENT']]]], 'stmt', b => stmt(`await A.ringerMode('${F(b, 'M')}');`));
  block('net', 'act_media', '미디어 %1', [['d', 'K', [['재생/일시정지', 'MEDIA_PLAY_PAUSE'], ['다음 곡', 'MEDIA_NEXT'], ['이전 곡', 'MEDIA_PREVIOUS'], ['정지', 'MEDIA_STOP']]]], 'stmt', b => stmt(`await A.media('${F(b, 'K')}');`));

  // =============== 전화 / 메시지 ===============
  block('phone', 'act_call', '📞 전화 걸기 %1', [['T', '01012345678']], 'stmt', b => stmt(`await A.call(${V(b, 'A0')});`));
  block('phone', 'act_dial', '전화 키패드에 번호 입력 %1', [['T', '01012345678']], 'stmt', b => stmt(`await A.dial(${V(b, 'A0')});`));
  block('phone', 'act_answer', '전화 받기', [], 'stmt', b => stmt('await A.answerCall();'));
  block('phone', 'act_endcall', '전화 끊기', [], 'stmt', b => stmt('await A.endCall();'));
  block('phone', 'act_sms', '✉ 문자 작성 번호 %1 내용 %2', [['T', '01012345678'], ['T', '곧 도착해요']], 'stmt', b => stmt(`await A.sms(${V(b, 'A0')}, ${V(b, 'A1')});`), '문자 앱에 내용을 채워 엽니다 (보내기는 탭 블록 등으로)');
  block('phone', 'act_share', '공유하기 %1', [['T', '공유할 글']], 'stmt', b => stmt(`await A.share(${V(b, 'A0')});`));
  block('phone', 'val_call', '통화 상태 (idle/ringing/offhook)', [], 'str', b => val('(await A.callState())'));

  // =============== 기기 정보 (값) ===============
  block('info', 'val_battery', '🔋 배터리 %', [], 'num', b => val('(await A.battery())'));
  block('info', 'val_battemp', '배터리 온도 ℃', [], 'num', b => val('(await A.batteryTemp())'));
  block('info', 'val_charging', '충전 중인가?', [], 'bool', b => val('(await A.charging())'));
  block('info', 'val_light', '💡 주변 밝기 (조도 lux)', [], 'num', b => val('(await A.light())'));
  block('info', 'val_brightness', '화면 밝기 설정값 (0~255)', [], 'num', b => val('(await A.brightness())'));
  block('info', 'val_luma', '화면 내용 평균 밝기 (0~255)', [], 'num', b => val('(await A.screenLuma())'));
  block('info', 'val_screenon', '화면이 켜져 있는가?', [], 'bool', b => val('(await A.screenOn())'));
  block('info', 'val_locked', '잠겨 있는가?', [], 'bool', b => val('(await A.locked())'));
  block('info', 'val_wifi', '와이파이 연결되어 있는가?', [], 'bool', b => val('(await A.wifiOn())'));
  block('info', 'val_ip', 'IP 주소', [], 'str', b => val('(await A.ip())'));
  block('info', 'val_orient', '화면 방향 (portrait/landscape)', [], 'str', b => val('(await A.orientation())'));
  block('info', 'val_volume', '%1 볼륨', [['d', 'S', STREAMS]], 'num', b => val(`(await A.volume(${F(b, 'S')}))`));
  block('info', 'val_notifs', '현재 알림 목록 (글자)', [], 'str', b => val('(await A.notifText())'));
  block('info', 'val_model', '기기 모델명', [], 'str', b => val('(await A.model())'));
  block('info', 'val_android', '안드로이드 버전', [], 'str', b => val('(await A.androidVersion())'));
  block('info', 'val_screensize', '화면 %1', [['d', 'K', [['가로 크기(px)', 'W'], ['세로 크기(px)', 'H']]]], 'num', b => val(F(b, 'K') === 'W' ? '(await A.screenW())' : '(await A.screenH())'));
  block('info', 'val_prop', '시스템 속성 %1', [['T', 'ro.product.manufacturer']], 'str', b => val(`(await A.prop(${V(b, 'A0')}))`));
  block('info', 'val_clock', '현재 %1', [['d', 'K', [['시', 'HOUR'], ['분', 'MINUTE'], ['초', 'SECOND'], ['시:분 (HH:MM)', 'HHMM'], ['요일 (0=일)', 'WEEKDAY'], ['일', 'DAY'], ['월', 'MONTH'], ['년', 'YEAR'], ['타임스탬프(ms)', 'TS']]]], 'any', b => [`A.clock('${F(b, 'K')}')`, O.FUNCTION_CALL]);

  // =============== 파일 / 시스템 ===============
  block('sys', 'act_shell', '💻 셸 명령 실행 %1', [['T', 'echo hello']], 'stmt', b => stmt(`await A.log(await A.shell(${V(b, 'A0')}));`), 'adb shell 명령. 결과는 로그에 표시');
  block('sys', 'val_shell', '셸 명령 결과 %1', [['T', 'date']], 'str', b => val(`(await A.shell(${V(b, 'A0')}))`));
  block('sys', 'act_adb', 'adb 명령 실행 (adb 뒤 부분) %1', [['T', 'get-state']], 'stmt', b => stmt(`await A.log(await A.adbCmd(${V(b, 'A0')}));`));
  block('sys', 'act_push', 'PC → 휴대폰 파일 보내기 %1 → %2', [['T', 'C:\\file.txt'], ['T', '/sdcard/Download/']], 'stmt', b => stmt(`await A.push(${V(b, 'A0')}, ${V(b, 'A1')});`));
  block('sys', 'act_pull', '휴대폰 → PC 파일 가져오기 %1 → %2', [['T', '/sdcard/DCIM/Camera/'], ['T', '']], 'stmt', b => stmt(`await A.pull(${V(b, 'A0')}, ${V(b, 'A1')});`), 'PC 경로를 비우면 downloads 폴더');
  block('sys', 'act_savefile', 'PC 파일 %1 에 %2 %3', [['T', 'log.txt'], ['T', '내용'], ['d', 'M', [['한 줄 추가', 'true'], ['덮어쓰기', 'false']]]], 'stmt', b => stmt(`await A.saveFile(${V(b, 'A0')}, ${V(b, 'A1')}, ${F(b, 'M')});`));
  block('sys', 'act_setting_put', '시스템 설정 쓰기 %1 키 %2 값 %3', [['d', 'NS', [['system', 'system'], ['secure', 'secure'], ['global', 'global']]], ['T', 'screen_off_timeout'], ['T', '60000']], 'stmt', b => stmt(`await A.putSetting('${F(b, 'NS')}', ${V(b, 'A0')}, ${V(b, 'A1')});`));
  block('sys', 'val_setting_get', '시스템 설정 읽기 %1 키 %2', [['d', 'NS', [['system', 'system'], ['secure', 'secure'], ['global', 'global']]], ['T', 'screen_off_timeout']], 'str', b => val(`(await A.getSetting('${F(b, 'NS')}', ${V(b, 'A0')}))`));
  block('sys', 'act_http', '웹 요청 보내기 %1 주소 %2 내용 %3', [['d', 'M', [['GET', 'GET'], ['POST', 'POST']]], ['T', 'https://example.com'], ['T', '{}']], 'stmt', b => stmt(F(b, 'M') === 'GET' ? `await A.httpGet(${V(b, 'A0')});` : `await A.httpPost(${V(b, 'A0')}, ${V(b, 'A1')});`), '웹훅 호출 등 (텔레그램/슬랙 알림 등)');
  block('sys', 'val_http', '웹 페이지 내용 가져오기 %1', [['T', 'https://example.com']], 'str', b => val(`(await A.httpGet(${V(b, 'A0')}))`));
  block('sys', 'act_reboot', '재부팅 %1', [['d', 'M', [['일반', ''], ['리커버리', 'recovery'], ['부트로더', 'bootloader']]]], 'stmt', b => stmt(`await A.reboot(${q(F(b, 'M'))});`));

  // =============== 웹 크롤러 (휴대폰 크롬) ===============
  const SEL_TIP = 'CSS 선택자. 끝에 @속성 을 붙이면 속성 값 (예: a@href, img@src). "크롤러" 탭에서 페이지 분석으로 찾을 수 있습니다';
  label('web', '🧍 사람처럼 (봇 감지 피하기)');
  block('web', 'human_on', '🧍 사람처럼 동작 %1 대기 %2 ~ %3 초 터치 흔들기 ±%4 px 타자 간격 %5 ~ %6 ms', [['d', 'ON', [['켜기', 'true'], ['끄기', 'false']]], ['n', 'MIN', 0.6], ['n', 'MAX', 2], ['n', 'JIT', 12], ['n', 'TMIN', 60], ['n', 'TMAX', 220]], 'stmt',
    b => stmt(`A.human(${F(b, 'ON')}, {minDelay: ${F(b, 'MIN')}, maxDelay: ${F(b, 'MAX')}, jitter: ${F(b, 'JIT')}, typeMin: ${F(b, 'TMIN')}, typeMax: ${F(b, 'TMAX')}});`),
    '켜면 이후 동작이 사람처럼 바뀝니다: 동작 사이 랜덤 대기(가끔 길게), 요소 안 랜덤 위치를 실제 터치, 손가락으로 끌어 스크롤, 한 글자씩 입력, 페이지를 연 뒤 읽는 척. 휴대폰 좌표 탭·스와이프도 위치와 속도가 흔들립니다');
  block('web', 'act_wait_random', '⏳ %1 ~ %2 초 사이 랜덤 대기', [['N', 1], ['N', 3]], 'stmt', b => stmt(`await A.waitRandom(${V(b, 'A0', 1)}, ${V(b, 'A1', 3)});`));  label('web', '🌐 페이지 열기');
  block('web', 'web_open', '🌐 크롬에서 %1 열기 %2', [['T', 'https://news.ycombinator.com'], ['d', 'NEW', [['현재 탭', 'false'], ['새 탭', 'true']]]], 'stmt', b => stmt(`await A.webOpen(${V(b, 'A0')}, ${F(b, 'NEW')});`), '휴대폰 크롬으로 페이지를 열고 다 읽힐 때까지 기다립니다');
  block('web', 'web_nav', '페이지 %1', [['d', 'M', [['뒤로 가기', 'back'], ['새로고침', 'reload'], ['로딩 끝날 때까지 기다리기', 'load']]]], 'stmt', b => stmt({ back: 'await A.webBack();', reload: 'await A.webReload();', load: 'await A.webWaitLoad();' }[F(b, 'M')]));
  block('web', 'web_wait_for', '요소 %1 이(가) 나타날 때까지 최대 %2 초 기다리기', [['T', '.item'], ['N', 10]], 'stmt', b => stmt(`await A.webWaitFor(${V(b, 'A0')}, ${V(b, 'A1', 10)});`));
  block('web', 'web_info', '페이지 %1', [['d', 'K', [['제목', 'webTitle'], ['주소', 'webUrl']]]], 'str', b => val(`(await A.${F(b, 'K')}())`));
  label('web', '📄 가져오기');
  block('web', 'web_get', '요소 %1 의 글자', [['T', 'h1']], 'str', b => val(`(await A.webGet(${V(b, 'A0')}))`), SEL_TIP);
  block('web', 'web_list', '요소 %1 모두 가져오기 (목록)', [['T', 'a@href']], 'any', b => val(`(await A.webList(${V(b, 'A0')}))`), SEL_TIP);
  block('web', 'web_rows', '항목 %1 마다 칸 %2 가져오기 (표)', [['T', '.titleline'], ['T', 'a | a@href']], 'any', b => val(`(await A.webRows(${V(b, 'A0')}, ${V(b, 'A1')}))`), '항목 선택자마다 한 행. 칸은 | 로 구분하고 각 칸은 항목 안의 선택자 (@속성 가능). 결과는 [[칸1, 칸2], ...]');
  block('web', 'web_table', '표 %1 가져오기', [['T', 'table']], 'any', b => val(`(await A.webTable(${V(b, 'A0')}))`), '<table> 의 각 줄을 [[칸1, 칸2, ...], ...] 로');
  block('web', 'web_count', '요소 %1 개수', [['T', 'a']], 'num', b => val(`(await A.webCount(${V(b, 'A0')}))`));
  block('web', 'web_exists', '요소 %1 이(가) 있는가', [['T', '.next']], 'bool', b => val(`(await A.webExists(${V(b, 'A0')}))`));
  block('web', 'web_has', '페이지에 글자 %1 이(가) 있는가', [['T', '품절']], 'bool', b => val(`(await A.webHas(${V(b, 'A0')}))`));
  block('web', 'web_analyze', '🔎 페이지 분석 (결과 인식)', [], 'any', b => val('(await A.webAnalyze())'), '제목, 제목줄, 링크 수, 반복되는 목록 후보(선택자)를 자동으로 찾아 로그에 보여 주고 값으로 돌려줍니다');
  block('web', 'web_ocr', '🔤 웹 페이지 보이는 부분 글자 인식 (OCR)', [], 'str', b => val('(await A.ocrWeb())'), '이미지·캔버스로 된 글자를 읽을 때');
  block('web', 'web_eval', '페이지에서 자바스크립트 실행 %1', [['T', 'document.title']], 'any', b => val(`(await A.webEval(${V(b, 'A0')}))`), '고급: 식 또는 return 문');
  label('web', '👆 조작');
  block('web', 'web_click', '요소 %1 클릭', [['T', 'a.morelink']], 'stmt', b => stmt(`await A.webClick(${V(b, 'A0')});`));
  block('web', 'web_click_text', '글자 %1 이(가) 있는 버튼/링크 클릭', [['T', '더보기']], 'stmt', b => stmt(`await A.webClickText(${V(b, 'A0')});`));
  block('web', 'web_type', '입력칸 %1 에 %2 입력 %3', [['T', 'input[name=q]'], ['T', '검색어'], ['d', 'E', [['', 'false'], ['후 엔터', 'true']]]], 'stmt', b => stmt(`await A.webType(${V(b, 'A0')}, ${V(b, 'A1')}, ${F(b, 'E')});`));
  block('web', 'web_scroll', '페이지 스크롤 %1', [['d', 'D', [['아래로', 'down'], ['위로', 'up'], ['맨 아래로', 'bottom'], ['맨 위로', 'top']]]], 'stmt', b => stmt(`await A.webScroll('${F(b, 'D')}');`));
  block('web', 'web_at_bottom', '페이지 맨 아래인가', [], 'bool', b => val('(await A.webAtBottom())'));
  block('web', 'web_shot', '웹 페이지 캡처 %1', [['d', 'F', [['보이는 부분', 'false'], ['전체 페이지', 'true']]]], 'stmt', b => stmt(`await A.webScreenshot(${F(b, 'F')});`));
  label('web', '💾 결과 저장');
  block('web', 'save_csv', 'CSV 파일 %1 에 %2 %3 머리줄 %4', [['T', '결과.csv'], ['T', ''], ['d', 'M', [['덮어쓰기', 'false'], ['이어 쓰기', 'true']]], ['T', '제목, 링크']], 'stmt', b => stmt(`await A.saveCsv(${V(b, 'A0')}, ${V(b, 'A1', '[]')}, ${F(b, 'M')}, ${V(b, 'A2')});`), '목록이나 표를 crawl 폴더에 CSV 로 저장 (엑셀에서 바로 열림). 머리줄은 쉼표로 구분, 비우면 없음');
  block('web', 'save_json', 'JSON 파일 %1 에 %2 저장', [['T', '결과.json'], ['T', '']], 'stmt', b => stmt(`await A.saveJson(${V(b, 'A0')}, ${V(b, 'A1', 'null')});`));
  block('web', 'read_json', 'JSON 파일 %1 읽기', [['T', '결과.json']], 'any', b => val(`(await A.readJson(${V(b, 'A0')}))`), '이전에 저장한 결과와 비교할 때');
  label('web', '🧩 결과 다루기');
  block('web', 'val_field', '%1 의 %2 번째 칸 / 이름', [['T', ''], ['T', '1']], 'any', b => [`A.field(${V(b, 'A0', 'null')}, ${V(b, 'A1', '1')})`, O.FUNCTION_CALL], '목록이면 번호(1부터), 분석 결과 같은 객체면 이름 (title, url, links, lists ...)');
  block('web', 'val_match', '%1 에서 정규식 %2 에 맞는 것 모두', [['T', ''], ['T', '(\\d[\\d,]*)원']], 'any', b => [`A.matchAll(${V(b, 'A0')}, ${V(b, 'A1')})`, O.FUNCTION_CALL], '괄호 그룹이 있으면 그 부분만. 가격·숫자 뽑기 등');
  block('web', 'val_to_json', '%1 을(를) 글자(JSON)로', [['T', '']], 'str', b => [`A.toJson(${V(b, 'A0', 'null')})`, O.FUNCTION_CALL]);

  // =============== 흐름 ===============
  block('flow', 'act_wait', '⏳ %1 초 기다리기', [['N', 1]], 'stmt', b => stmt(`await A.wait(${V(b, 'A0', 1)});`));
  block('flow', 'act_wait_random2', '⏳ %1 ~ %2 초 사이 랜덤 대기', [['N', 1], ['N', 3]], 'stmt', b => stmt(`await A.waitRandom(${V(b, 'A0', 1)}, ${V(b, 'A1', 3)});`));
  block('flow', 'act_wait_until', '%1 이(가) 참이 될 때까지 기다리기', [['B']], 'stmt', b => stmt(`while (!(${V(b, 'A0', 'false')})) { await A.waitMs(500); }`));
  block('flow', 'act_stop', '⏹ 프로그램 중지', [], 'stmt', b => stmt('await A.stop();'));
  label('flow', '🛡 오류 처리');
  defs.push({ type: 'flow_try', message0: '🛡 시도하기 %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], message1: '⚠ 오류가 나면 %1', args1: [{ type: 'input_statement', name: 'CATCH' }], previousStatement: null, nextStatement: null, colour: COLORS.flow, tooltip: '안쪽 블록에서 오류가 나도 프로그램이 멈추지 않고 \'오류가 나면\' 쪽을 실행합니다. 오류 내용은 \'오류 내용\' 블록으로' });
  G.forBlock['flow_try'] = b => `try {\n${body(b)}} catch (__e) {\n  if (__e && __e.stop) throw __e;\n  A.setError(__e);\n${G.statementToCode(b, 'CATCH')}}\n`;
  toolbox.flow.push({ kind: 'block', type: 'flow_try' });
  defs.push({ type: 'flow_retry', message0: '🔁 실패하면 %1 번까지 다시 시도 (간격 %2 초) %3 %4', args0: [{ type: 'input_value', name: 'TIMES', check: ['Number', 'String'] }, { type: 'input_value', name: 'SEC', check: ['Number', 'String'] }, { type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], inputsInline: true, previousStatement: null, nextStatement: null, colour: COLORS.flow, tooltip: '안쪽 블록이 오류로 실패하면 잠시 기다렸다가 처음부터 다시 실행합니다. 끝까지 실패하면 오류를 냅니다' });
  G.forBlock['flow_retry'] = b => `await A.retry(${V(b, 'TIMES', 3)}, ${V(b, 'SEC', 1)}, async () => {\n${body(b)}});\n`;
  toolbox.flow.push({ kind: 'block', type: 'flow_retry', inputs: { TIMES: S.num(3), SEC: S.num(1) } });
  block('flow', 'act_strict', '찾지 못하면 오류로 처리 %1', [['d', 'ON', ON_OFF]], 'stmt', b => stmt(`A.strictMode(${F(b, 'ON')});`), '켜면 글자·요소·이미지를 못 찾았을 때 경고만 하지 않고 오류를 냅니다. 다시 시도·시도하기 블록과 같이 쓰세요');
  block('flow', 'act_fail', '❗ 오류 내기 %1', [['T', '원하는 화면이 아닙니다']], 'stmt', b => stmt(`await A.fail(${V(b, 'A0')});`), '직접 오류를 냅니다. 시도하기 블록의 \'오류가 나면\' 쪽으로 넘어갑니다');
  block('flow', 'val_error', '오류 내용', [], 'str', b => ['A.lastError()', O.FUNCTION_CALL], '마지막으로 잡은 오류 메시지');

  Blockly.common.defineBlocksWithJsonArray(defs);
  window.BLOCK_TEXT = Object.fromEntries(defs.map(d => [d.type, (d.message0 + (d.message1 && d.message1 !== '%1' ? ' ' + d.message1 : '')).replace(/%\d/g, '…').replace(/\s+/g, ' ').trim()]));
  // 시작 블록 모자 모양
  for (const d of defs) if (d.hat) { const t = d.type; const orig = Blockly.Blocks[t].init; Blockly.Blocks[t].init = function () { orig.call(this); this.hat = 'cap'; }; }

  // ---------- 기본 블록 덮어쓰기 ----------
  G.forBlock['text_print'] = (b) => stmt(`await A.log(${V(b, 'TEXT')});`);
  G.forBlock['procedures_callreturn'] = function (b, g) {
    const name = g.getProcedureName(b.getFieldValue('NAME'));
    const args = b.getVarModels().map((_, i) => g.valueToCode(b, 'ARG' + i, O.NONE) || 'null');
    return [`(await ${name}(${args.join(', ')}))`, O.ATOMIC];
  };
  G.forBlock['procedures_callnoreturn'] = function (b, g) { return G.forBlock['procedures_callreturn'](b, g)[0] + ';\n'; };
  G.INFINITE_LOOP_TRAP = 'await A.tick();\n';

  window.generateCode = function (ws) {
    G.init(ws);
    let code = G.workspaceToCode(ws);
    // 함수 블록을 async 로
    for (const [name] of Blockly.Procedures.allProcedures(ws).flat()) {
      const safe = G.getProcedureName(name);
      code = code.replace(new RegExp('^function ' + safe + '\\(', 'm'), 'async function ' + safe + '(');
    }
    return code;
  };

  const CAT_NAMES = { trigger: '⚡ 트리거', popup: '💬 팝업·알림', app: '📱 앱', input: '👆 터치·입력', ui: '🔍 화면 요소', screen: '🖥 화면·전원', net: '📶 연결·소리', phone: '📞 전화·문자', info: '📊 기기 정보', web: '🌐 웹 크롤러', sys: '🛠 파일·시스템', flow: '⏳ 대기·흐름' };
  const cats = Object.keys(CAT_NAMES).map(k => ({ kind: 'category', name: CAT_NAMES[k], colour: COLORS[k], contents: (window.CAT_HELP && CAT_HELP[k] ? [{ kind: 'label', text: CAT_HELP[k], 'web-class': 'catHelp' }] : []).concat(toolbox[k]) }));
  const blk = (type, inputs, fields) => ({ kind: 'block', type, inputs, fields });
  cats.push({ kind: 'sep' });
  cats.push({ kind: 'category', name: '논리', categorystyle: 'logic_category', contents: [blk('controls_if'), blk('controls_if', undefined, undefined), blk('logic_compare'), blk('logic_operation'), blk('logic_negate'), blk('logic_boolean'), blk('logic_ternary')].map((b, i) => i === 1 ? { kind: 'block', type: 'controls_if', extraState: { hasElse: true } } : b) });
  cats.push({ kind: 'category', name: '반복', categorystyle: 'loop_category', contents: [blk('controls_repeat_ext', { TIMES: S.num(10) }), blk('controls_whileUntil', { BOOL: S.bool(true) }), blk('controls_for', { FROM: S.num(1), TO: S.num(10), BY: S.num(1) }), blk('controls_forEach'), blk('controls_flow_statements')] });
  cats.push({ kind: 'category', name: '수학', categorystyle: 'math_category', contents: [blk('math_number'), blk('math_arithmetic', { A: S.num(1), B: S.num(1) }), blk('math_single'), blk('math_round'), blk('math_modulo', { DIVIDEND: S.num(10), DIVISOR: S.num(3) }), blk('math_random_int', { FROM: S.num(1), TO: S.num(100) }), blk('math_constrain', { LOW: S.num(0), HIGH: S.num(255) }), blk('math_number_property')] });
  cats.push({ kind: 'category', name: '텍스트', categorystyle: 'text_category', contents: [blk('text'), blk('text_join'), blk('text_append', { TEXT: S.txt('') }), blk('text_length'), blk('text_isEmpty'), blk('text_indexOf'), blk('text_charAt'), blk('text_getSubstring'), blk('text_changeCase'), blk('text_trim'), blk('text_print', { TEXT: S.txt('hello') })] });
  cats.push({ kind: 'category', name: '목록', categorystyle: 'list_category', contents: [blk('lists_create_with'), blk('lists_repeat', { NUM: S.num(5) }), blk('lists_length'), blk('lists_isEmpty'), blk('lists_indexOf'), blk('lists_getIndex'), blk('lists_setIndex'), blk('lists_split', { DELIM: S.txt(',') })] });
  cats.push({ kind: 'category', name: '변수', categorystyle: 'variable_category', custom: 'VARIABLE' });
  cats.push({ kind: 'category', name: '함수', categorystyle: 'procedure_category', custom: 'PROCEDURE' });
  window.TOOLBOX = { kind: 'categoryToolbox', contents: cats };
})();
