// 안드로이드 버전별 지원 표
// 규칙: [시작 API, 끝 API, 'no'(미지원) | 'part'(제한/대체 동작), 설명]
'use strict';
(function () {
  const VER = { 21: '5.0', 22: '5.1', 23: '6', 24: '7', 25: '7.1', 26: '8', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16' };
  const name = sdk => 'Android ' + (VER[sdk] || '?') + ` (API ${sdk})`;
  const MAX = 99;
  const CHROME = [[0, 20, 'no', '크롬 원격 디버깅은 Android 5부터'], [21, 28, 'part', 'Android 9 이하는 크롬이 138 버전까지만 업데이트됩니다. 지금은 잘 되지만 앞으로 일부 사이트가 안 열릴 수 있어요']];

  const RULES = {
    // 팝업·알림
    act_notify: [[0, 27, 'part', 'Android 9 미만은 ADB 알림 명령이 없어 휴대폰 전체화면 메시지로 대신 보여 줍니다']],
    act_vibrate: [[0, 25, 'no', 'Android 8 미만은 ADB 진동 명령이 없습니다']],
    // 앱
    act_clear_cache: [[0, 33, 'part', 'Android 14 미만은 외부 저장소 캐시만 지웁니다 (앱 내부 캐시는 "모든 앱 캐시 정리" 블록으로)']],
    act_grant: [[0, 22, 'no', 'Android 6 미만은 실행 중 권한이 없습니다 (설치할 때 모두 허용됨)']],
    // 입력
    act_text: [[0, 23, 'part', '영문·숫자는 되지만 한글은 ADBKeyBoard 앱이 있어야 합니다 (Android 7+ 는 앱 없이도 클립보드 방식으로 됨)']],
    act_paste: [[0, 23, 'no', '붙여넣기 키는 Android 7부터']],
    val_clip_get: [[29, MAX, 'part', 'Android 10+ 는 기기에 따라 클립보드 읽기가 막혀 빈 글자가 올 수 있습니다']],
    // 화면
    act_dark: [[0, 28, 'no', '시스템 다크 모드는 Android 10부터']],
    act_unlock: [[0, MAX, 'part', '패턴 잠금은 풀 수 없습니다 (PIN·비밀번호·잠금 없음만)']],
    // 연결
    act_bt: [[0, 25, 'part', '블루투스를 직접 켜고 끄지 못해 휴대폰에 확인 창을 띄웁니다']],
    act_airplane: [[0, 29, 'part', 'Android 11 미만은 비행기 모드를 직접 못 바꿔 설정 화면을 엽니다']],
    act_dnd: [[0, 27, 'part', 'Android 9 미만은 설정값으로 시도합니다. 기기에 따라 안 될 수 있어요']],
    act_ringer: [[0, 30, 'part', 'Android 12 미만은 벨소리 볼륨을 0/7 로 바꿔 흉내 냅니다']],
    act_location: [[0, 29, 'part', 'Android 11 미만은 설정값으로 바꿉니다. 기기에 따라 안 될 수 있어요']],
    act_nfc: [[0, MAX, 'part', 'NFC 가 없는 휴대폰에서는 동작하지 않습니다']],
    // 전화
    act_sms: [[0, MAX, 'part', '문자 작성 화면만 열어 줍니다. 보내기 버튼은 탭 블록으로 눌러야 해요']],
    // 기기 정보
    val_light: [[0, MAX, 'part', '조도 센서 값을 읽을 수 없는 제조사도 있습니다']],
    trg_light: [[0, MAX, 'part', '조도 센서 값을 읽을 수 없는 제조사도 있습니다']],
  };
  // 웹 크롤러 블록은 모두 크롬 규칙
  for (const t of ['web_open', 'web_nav', 'web_wait_for', 'web_info', 'web_get', 'web_list', 'web_rows', 'web_table', 'web_count', 'web_exists', 'web_has', 'web_analyze', 'web_ocr', 'web_eval', 'web_click', 'web_click_text', 'web_type', 'web_scroll', 'web_at_bottom', 'web_shot', 'trg_web_text']) RULES[t] = CHROME;

  // 블록이 아닌 기능 (도움말 표)
  const FEATURES = [
    ['블록 자동화 전체', 21, '', 'Android 5.0 이상. 그 아래 버전은 지원하지 않습니다'],
    ['실시간 화면 (H.264)', 21, '', '휴대폰 화면 녹화 기능으로 영상 전송. 일부 기기는 해상도를 낮춰야 할 수 있어요'],
    ['빠른 터치 (직접 입력)', 21, '', '셸이 터치 장치에 쓸 수 없는 기기는 자동으로 일반 입력 명령을 씁니다 (조금 느림)'],
    ['화면 녹화', 21, '', '3분마다 파일이 나뉘어 저장됩니다 (안드로이드 제한)'],
    ['글자 인식(OCR)·이미지 찾기', 21, '', 'PC 에서 처리하므로 모든 버전'],
    ['한글 입력·클립보드', 24, '', 'Android 7 미만은 ADBKeyBoard 앱이 있어야 한글 입력 가능'],
    ['휴대폰 알림 띄우기', 28, 'part', 'Android 9 미만은 전체화면 메시지로 대체'],
    ['다크 모드', 29, 'no', 'Android 10 미만 미지원'],
    ['비행기 모드 직접 전환', 30, 'part', 'Android 11 미만은 설정 화면을 열어 줌'],
    ['무선 디버깅 페어링 (코드)', 30, 'no', 'Android 11 미만은 USB 로 연결한 뒤 "USB→무선 전환" 사용'],
    ['웹 크롤러 (최신 크롬)', 29, 'part', 'Android 9 이하는 크롬 138 이 마지막 — 지금은 동작'],
    ['여러 기기 동시 실행·예약·여러 기기 화면', 21, '', '모든 버전'],
    ['빠른 키보드 (ADBKeyBoard)', 21, '', 'ADBKeyBoard 앱 설치 시. 없으면 일반 입력 명령 (느림)'],
    ['작업 관리자', 23, 'part', 'Android 6 미만은 top 형식이 달라 일부 값이 비어 보일 수 있음'],
    ['앱 설치·삭제·데이터 삭제', 21, '', '모든 버전. 시스템 앱은 사용자에게서만 삭제'],
    ['앱 캐시만 삭제', 34, 'part', 'Android 14 미만은 공용 저장소 쪽 캐시만 지움 (모든 앱 캐시 정리는 모든 버전)'],
  ];

  function compatFor(type, sdk) {
    if (!sdk) return null;
    for (const [a, b, level, note] of RULES[type] || []) if (sdk >= a && sdk <= b) return { level, note };
    return null;
  }
  // 작업 공간·도구상자 블록에 표시
  function mark(block, sdk, inFlyout) {
    const c = compatFor(block.type, sdk);
    const txt = c ? (c.level === 'no' ? '⛔ ' + name(sdk) + ' 미지원\n' : '⚠ ' + name(sdk) + ' 제한\n') + c.note : null;
    try { block.setWarningText(txt, 'compat'); } catch (_) { block.setWarningText(txt); }
    if (inFlyout) {
      // 도구상자에서는 ⚠ 아이콘이 안 보이므로 설명(툴팁) 맨 앞에 붙임
      if (block._origTip === undefined) block._origTip = block.tooltip;
      block.setTooltip(txt ? txt + '\n\n' + (typeof block._origTip === 'function' ? block._origTip() : block._origTip || '') : block._origTip);
      const off = !!(c && c.level === 'no');
      if (block.setDisabledReason) block.setDisabledReason(off, 'compat'); else block.setEnabled(!off);
    }
  }
  let curSdk = 0;
  function applyCompat(ws, sdk) {
    curSdk = sdk;
    for (const b of ws.getAllBlocks(false)) mark(b, sdk, false);
    const fl = ws.getFlyout && ws.getFlyout();
    if (fl && fl.isVisible && fl.isVisible()) for (const b of fl.getWorkspace().getAllBlocks(false)) mark(b, sdk, true);
  }
  function watch(ws) {
    ws.addChangeListener(e => {
      if (e.type === Blockly.Events.BLOCK_CREATE && curSdk) for (const id of e.ids || [e.blockId]) { const b = ws.getBlockById(id); if (b) mark(b, curSdk, false); }
      if (e.type === Blockly.Events.TOOLBOX_ITEM_SELECT) setTimeout(() => { const fl = ws.getFlyout(); if (fl && curSdk) for (const b of fl.getWorkspace().getAllBlocks(false)) mark(b, curSdk, true); }, 0);
    });
  }
  // 도움말용 표 HTML
  const range = (a, b) => b < 21 ? 'Android 5 미만' : a <= 0 && b >= MAX ? '모든 버전' : a <= 0 ? 'Android ' + VER[b] + ' 이하' : b >= MAX ? 'Android ' + VER[a] + ' 이상' : 'Android ' + VER[a] + ' ~ ' + VER[b];
  function compatHtml(sdk) {
    const rows = Object.entries(RULES).filter(([t]) => !t.startsWith('web_') || t === 'web_open');
    const cell = (lv) => lv === 'no' ? '<span class="cNo">⛔ 미지원</span>' : lv === 'part' ? '<span class="cPart">⚠ 제한</span>' : '<span class="cOk">✅ 지원</span>';
    let html = `<p>위쪽 <b>🤖 버전</b> 메뉴에서 고른 버전${sdk ? ` (<b>${name(sdk)}</b>)` : ''} 기준으로 표시합니다. 버전을 고르면 도구상자에서 <b>안 되는 블록은 흐리게</b>, 제한이 있는 블록은 <b>⚠</b> 가 붙습니다.</p>
      <h4>기능별</h4><table class="grid compat"><tr><th>기능</th><th>필요 버전</th><th>${sdk ? name(sdk) : '선택한 버전'}</th><th>설명</th></tr>` +
      FEATURES.map(([f, min, lv, note]) => `<tr><td>${f}</td><td>${VER[min] ? 'Android ' + VER[min] + '+' : ''}</td><td>${sdk ? cell(sdk >= min ? '' : (lv || 'no')) : ''}</td><td>${note}</td></tr>`).join('') + '</table>' +
      `<h4>블록별 제한</h4><table class="grid compat"><tr><th>블록</th><th>버전</th><th>${sdk ? name(sdk) : ''}</th><th>설명</th></tr>` +
      rows.map(([t, rules]) => rules.map(([a, b, lv, note]) => `<tr><td>${t === 'web_open' ? '🌐 웹 크롤러 블록 전체' : esc((window.BLOCK_TEXT && BLOCK_TEXT[t]) || t)}</td><td>${range(a, b)}</td><td>${sdk ? (sdk >= a && sdk <= b ? cell(lv) : cell('')) : cell(lv)}</td><td>${note}</td></tr>`).join('')).join('') + '</table>' +
      `<p class="hint">이 밖의 블록은 Android 5 이상 모든 버전에서 동작합니다. 다만 제조사(삼성·LG 등)마다 설정 이름이나 화면 구조가 달라 일부 동작이 다를 수 있어요. 시험한 기기: 삼성 Galaxy S8+ (Android 8.0).</p>`;
    return html;
  }
  window.ANDROID_VER = VER;
  window.Compat = { compatFor, applyCompat, watch, compatHtml, name, get sdk() { return curSdk; } };
})();
