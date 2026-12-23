// 도움말: 도움말 센터, 처음 실행 안내, 카테고리 설명, 블록 설명 메뉴, 앱 이름 사전
'use strict';

// 블록 카테고리 맨 위에 보이는 한 줄 설명
window.CAT_HELP = {
  trigger: '💡 "언제?" — 꺼내서 안에 동작을 끼우세요',
  popup: '💡 휴대폰·PC 에 알림을 띄워요',
  app: '💡 앱 열기·닫기 (📦 앱 목록에서 끌어와도 돼요)',
  input: '💡 누르기·쓸기·입력 (좌표는 화면 탭에서 확인)',
  ui: '💡 버튼·글자를 찾아 누르기 · 🔤 OCR',
  screen: '💡 밝기·화면 켜기/끄기·캡처·녹화',
  net: '💡 와이파이·블루투스·소리',
  phone: '💡 전화·문자',
  info: '💡 휴대폰 값 읽기 → "만약" 과 함께',
  web: '💡 크롬으로 웹 내용 가져오기 (크롤러 탭)',
  sys: '💡 파일·셸 명령·웹 요청 (고급)',
  flow: '💡 기다리기·멈추기',
};

// 자주 쓰는 앱의 한글 이름 (휴대폰에서 앱 이름을 바로 읽을 수 없어 사전으로 보여 줌)
window.APP_NAMES = {
  'com.android.chrome': '크롬', 'com.google.android.youtube': '유튜브', 'com.kakao.talk': '카카오톡', 'com.nhn.android.search': '네이버',
  'com.naver.whale': '웨일', 'com.sec.android.app.sbrowser': '삼성 인터넷', 'com.android.settings': '설정', 'com.samsung.android.dialer': '전화',
  'com.samsung.android.messaging': '메시지', 'com.google.android.apps.messaging': '메시지', 'com.sec.android.gallery3d': '갤러리',
  'com.sec.android.app.camera': '카메라', 'com.samsung.android.calendar': '캘린더', 'com.sec.android.app.clockpackage': '시계',
  'com.sec.android.app.myfiles': '내 파일', 'com.android.vending': 'Play 스토어', 'com.google.android.gm': 'Gmail',
  'com.google.android.apps.maps': '구글 지도', 'com.google.android.apps.photos': '구글 포토', 'com.google.android.googlequicksearchbox': '구글',
  'com.instagram.android': '인스타그램', 'com.facebook.katana': '페이스북', 'com.twitter.android': 'X(트위터)', 'com.whatsapp': '왓츠앱',
  'com.netflix.mediaclient': '넷플릭스', 'com.spotify.music': '스포티파이', 'com.iloen.melon': '멜론', 'com.coupang.mobile': '쿠팡',
  'com.kakao.taxi': '카카오T', 'net.daum.android.map': '카카오맵', 'com.nhn.android.nmap': '네이버 지도', 'com.kakaobank.channel': '카카오뱅크',
  'viva.republica.toss': '토스', 'com.nhn.android.blog': '네이버 블로그', 'com.nhn.android.webtoon': '네이버 웹툰', 'com.ktcs.whowho': '후후',
  'com.sampleapp': '배달의민족', 'com.towneers.www': '당근', 'kr.co.vcnc.android.couple': '비트윈',
  'com.zhiliaoapp.musically': '틱톡', 'com.ss.android.ugc.trill': '틱톡', 'com.discord': '디스코드', 'org.telegram.messenger': '텔레그램',
  'com.microsoft.teams': '팀즈', 'us.zoom.videomeetings': '줌', 'com.skt.tmap.ku': '티맵', 'com.elevenst': '11번가', 'com.ebay.kr.gmarket': 'G마켓',
  'com.samsung.android.app.notes': '삼성 노트', 'com.sec.android.app.popupcalculator': '계산기', 'com.samsung.android.oneconnect': 'SmartThings',
  'com.sec.android.app.launcher': '홈 화면', 'com.android.systemui': '시스템 UI', 'com.samsung.android.app.contacts': '연락처',
  'com.everytime.v2': '에브리타임', 'com.lguplus.paynow': '페이나우', 'com.wooribank.smart.npib': '우리은행', 'com.kbstar.kbbank': 'KB스타뱅킹',
  'com.shinhan.sbanking': '신한 SOL', 'nh.smart.banking': 'NH스마트뱅킹', 'com.samsung.android.spay': '삼성 페이', 'com.samsung.android.bixby.agent': '빅스비',
};
window.appName = pkg => {
  if (APP_NAMES[pkg]) return APP_NAMES[pkg];
  // 모르는 앱은 패키지 끝부분으로 이름을 짐작
  const parts = pkg.split('.').filter(p => !/^(com|net|org|kr|co|android|app|apps|mobile|sec|samsung|google)$/i.test(p));
  const last = parts[parts.length - 1] || pkg;
  return last.charAt(0).toUpperCase() + last.slice(1);
};

// ---------- 도움말 센터 ----------
window.HELP = [
  ['start', '🚀 시작하기', `
<h2>🚀 시작하기</h2>
<ol>
<li>휴대폰 <b>설정 → 휴대전화 정보 → 소프트웨어 정보</b>에서 <b>빌드 번호</b>를 7번 누르면 <b>개발자 옵션</b>이 생깁니다.</li>
<li><b>설정 → 개발자 옵션 → USB 디버깅</b>을 켭니다.</li>
<li>USB 로 PC 와 연결하고, 휴대폰에 뜨는 <b>"USB 디버깅을 허용하시겠습니까?"</b>에서 <b>허용</b>(항상 허용 체크)을 누릅니다.</li>
<li>위쪽 기기 칸에 휴대폰 이름이 보이면 준비 끝! 오른쪽에 휴대폰 화면이 실시간으로 나옵니다.</li>
</ol>
<div class="tip">💡 USB 없이 쓰려면 위의 <b>📶 무선</b> 버튼을 누르세요.</div>
<h3>첫 자동화 만들기</h3>
<ol>
<li>왼쪽 <b>⚡ 트리거</b>에서 <b>▶ 프로그램 시작할 때</b> 블록을 끌어다 놓습니다.</li>
<li><b>💬 팝업·알림</b>에서 <b>PC 화면에 팝업</b> 블록을 끌어서 트리거 블록 <b>안쪽</b>에 끼웁니다.</li>
<li>위의 <b>▶ 실행</b>(F5)을 누르면 팝업이 뜹니다. 🎉</li>
</ol>
<div class="tip">💡 <b>✨ 예제</b>에 바로 실행해 볼 수 있는 자동화가 13개 있어요.</div>`],
  ['blocks', '🧩 블록 쓰는 법', `
<h2>🧩 블록 쓰는 법</h2>
<ul>
<li><b>모자 모양(주황)</b> = 트리거. "언제?" 를 정합니다. 프로그램은 트리거에서 시작해요.</li>
<li><b>위아래가 끼워지는 블록</b> = 동작. 트리거 안에 위에서 아래 순서로 실행됩니다.</li>
<li><b>동그란/뾰족한 블록</b> = 값(숫자·글자·참거짓). 다른 블록의 빈칸에 끼웁니다.</li>
<li>트리거 밖에 혼자 있는 동작 블록은 <b>흐리게</b> 보이고 실행되지 않습니다.</li>
</ul>
<h3>편하게 쓰는 방법</h3>
<ul>
<li>블록을 <b>오른쪽 클릭 → ❓ 이 블록 설명</b> 으로 무엇을 하는지 볼 수 있어요. 마우스를 올려도 설명이 나옵니다.</li>
<li>화면 탭에서 메뉴를 <b>좌표·요소 확인</b>으로 바꾸고 휴대폰 화면을 클릭하면 <b>그 자리를 누르는 블록</b>을 바로 만들 수 있어요.</li>
<li>오른쪽 <b>📦 앱 목록</b>에서 앱을 작업 공간으로 끌어다 놓으면 <b>앱 열기</b> 블록이 생깁니다.</li>
<li>작업은 자동 저장되지만, <b>💾 저장</b>(Ctrl+S)으로 이름 붙여 저장하면 나중에 <b>📂 열기</b>로 불러올 수 있어요.</li>
<li>Ctrl+Z 되돌리기, Delete 지우기, Ctrl+C/V 복사·붙여넣기가 됩니다.</li>
</ul>`],
  ['triggers', '⚡ 트리거 예시', `
<h2>⚡ 트리거 예시</h2>
<ul>
<li><b>앱이 실행되었을 때</b>: 유튜브를 켜면 "30분만!" 알림</li>
<li><b>주변 밝기 &lt; 10</b>: 어두워지면 화면 밝기 낮추기</li>
<li><b>배터리 ≤ 20%</b>: PC 에 팝업</li>
<li><b>새 알림에 "택배" 포함</b>: 알림 내용을 PC 로 전달 (트리거 값 블록으로 내용 꺼내기)</li>
<li><b>매일 07:30</b>: 와이파이 켜고 뉴스 앱 열기</li>
<li><b>화면에 글자가 나타나면 / 🔤 OCR 로 보이면</b>: 그 글자 누르기 (게임 자동 클릭 등)</li>
<li><b>크롬 페이지에 "재입고"가 나타나면</b>: 알림</li>
</ul>
<div class="tip">💡 트리거는 ⚙ 설정의 감시 주기(기본 1.5초)마다 확인합니다. 실행 중에는 PC 에서 이 프로그램을 끄지 마세요. 창을 닫으면 트레이로 숨어서 계속 동작합니다.</div>`],
  ['screen', '📺 실시간 화면·녹화', `
<h2>📺 실시간 화면 · 캡처 · 녹화</h2>
<ul>
<li><b>▶ 실시간</b>: 휴대폰의 하드웨어 영상 인코더를 써서 지연 약 0.1~0.3초로 보여 줍니다. 느리면 화질을 <b>빠름(480p)</b>으로 바꾸세요.</li>
<li>클릭 메뉴가 <b>휴대폰 조작</b>이면 클릭 = 탭, 끌기 = 스와이프, 오래 누르기 = 길게 누르기 입니다.</li>
<li>아래 ◁ ○ ▢ 는 뒤로·홈·최근 앱 버튼입니다.</li>
<li><b>📷 캡처</b>: 지금 화면을 PNG 로 저장. <b>⏺ 녹화</b>: 다시 누를 때까지 mp4 로 녹화(3분마다 파일이 나뉨). <b>📁</b> 로 폴더를 엽니다.</li>
<li>블록으로도 할 수 있어요: <b>🖥 화면·전원 → 화면 녹화 시작/끝내고 저장, 스크린샷</b>.</li>
</ul>`],
  ['ocr', '🔤 글자 인식 (OCR)', `
<h2>🔤 글자 인식 (OCR)</h2>
<p>스크린샷 속 글자를 읽습니다. 버튼이 이미지로 되어 있는 <b>게임·광고·영상</b>처럼 "화면 요소" 블록으로 못 찾는 글자도 찾을 수 있어요. (Windows 내장 OCR 사용, 한국어·영어)</p>
<ol>
<li>화면 탭의 <b>🔤 글자 인식</b>을 누르면 인식한 글자에 노란 상자가 표시됩니다.</li>
<li>상자를 누르면 <b>"이 글자 인식해서 누르기"</b> 블록이나 <b>트리거</b>를 바로 만들 수 있어요.</li>
</ol>
<div class="tip">💡 작은 글자는 틀리게 읽을 수 있어요(예: 전화 → 전하). 찾을 글자는 띄어쓰기·대소문자를 무시하고 일부만 맞아도 찾습니다.</div>`],
  ['crawler', '🌐 웹 크롤러', `
<h2>🌐 웹 크롤러 (휴대폰 크롬)</h2>
<p>휴대폰 크롬으로 웹 페이지를 열고 글자·링크·표를 가져와 <b>CSV(엑셀)·JSON</b> 으로 저장합니다. 크롬 원격 디버깅을 쓰므로 따로 설치할 것이 없습니다.</p>
<h3>크롤러 탭에서 순서대로</h3>
<ol>
<li>주소를 넣고 <b>열기</b></li>
<li><b>🔎 페이지 분석</b> → 반복되는 목록 후보가 나옵니다 (예: 뉴스 제목 30개)</li>
<li>후보를 누르면 결과가 표로 보입니다</li>
<li><b>＋ 블록으로 추가</b> 또는 <b>💾 CSV 저장</b></li>
</ol>
<h3>선택자 쓰는 법</h3>
<ul>
<li><code>h1</code> 제목, <code>.title</code> class 가 title 인 것, <code>#main</code> id 가 main 인 것</li>
<li>끝에 <code>@href</code> → 링크 주소, <code>@src</code> → 이미지 주소</li>
<li><b>항목마다 칸</b>: 항목 <code>.item</code>, 칸 <code>.name | .price | a@href</code> → [이름, 가격, 링크] 표</li>
</ul>
<div class="tip">💡 결과 파일은 <b>문서\\ADB 블록 자동화\\crawl</b> 폴더에 저장됩니다. 크롤러 탭의 📁 결과 파일에서 열 수 있어요.</div>`],
  ['human', '🧍 사람처럼 동작', `
<h2>🧍 사람처럼 동작</h2>
<p>너무 빠르고 똑같은 자동 조작은 앱·웹사이트가 봇으로 알아챌 수 있어요. <b>🌐 웹 크롤러 → 🧍 사람처럼 동작 켜기</b> 블록을 프로그램 앞쪽에 두면 그 뒤 동작이 이렇게 바뀝니다:</p>
<ul>
<li>동작 사이 <b>랜덤 대기</b> (가끔 더 길게 멈춤)</li>
<li>버튼·요소 안 <b>랜덤 위치</b>를 실제 터치 (누르는 시간도 랜덤)</li>
<li>스크롤은 <b>손가락으로 끌기</b> (휘어진 경로, 랜덤 속도·거리)</li>
<li>글자는 <b>한 글자씩</b> 랜덤 간격으로 입력</li>
<li>페이지를 연 뒤 <b>읽는 척</b> 잠시 머물며 조금씩 스크롤</li>
<li>휴대폰 좌표 탭·스와이프도 위치(±px)와 속도가 흔들립니다</li>
</ul>
<div class="tip">💡 <b>⏳ a ~ b 초 사이 랜덤 대기</b> 블록도 있어요.</div>`],
  ['remote', '🌐 다른 PC 에서 접속', `
<h2>🌐 다른 PC 에서 접속</h2>
<ol>
<li><b>⚙ 설정 → 원격 접속</b>에서 <b>다른 PC 에서 접속 허용</b>을 켜고 저장합니다.</li>
<li>나오는 주소(예: <code>http://192.168.0.10:8790</code>)를 다른 PC 의 크롬·엣지 주소창에 입력합니다.</li>
<li>아이디·비밀번호를 넣으면 이 프로그램을 그대로 쓸 수 있어요.</li>
</ol>
<div class="tip">⚠ 접속한 사람은 휴대폰 조작과 자동화 실행을 모두 할 수 있습니다. 같은 집·회사 네트워크에서, 믿을 수 있는 사람에게만 알려 주세요. Windows 방화벽 창이 뜨면 <b>개인 네트워크 허용</b>을 누르세요.</div>`],
  ['keys', '⌨ 단축키', `
<h2>⌨ 단축키</h2>
<ul>
<li><b>F5</b> 실행 · <b>Shift+F5</b> 중지</li>
<li><b>Ctrl+S</b> 저장 · <b>Ctrl+O</b> 열기 · <b>Ctrl+N</b> 새로 만들기</li>
<li><b>F1</b> 도움말</li>
<li>블록: <b>Ctrl+Z</b> 되돌리기, <b>Ctrl+C / Ctrl+V</b> 복사·붙여넣기, <b>Delete</b> 지우기, 마우스 휠 = 위아래 이동, Ctrl+휠 = 확대·축소</li>
</ul>`],
  ['trouble', '🛠 문제 해결', `
<h2>🛠 문제 해결</h2>
<h3>휴대폰이 안 보여요</h3>
<ul>
<li>USB 케이블이 <b>충전 전용</b>이 아닌지 확인 (데이터 케이블 필요)</li>
<li>휴대폰 알림창에서 USB 모드를 <b>파일 전송</b>으로 바꿔 보기</li>
<li>휴대폰 화면의 <b>USB 디버깅 허용</b> 창을 놓쳤다면 케이블을 다시 꽂기</li>
<li>기기 칸에 <b>(권한 필요)</b>가 보이면 휴대폰에서 허용을 누르세요</li>
</ul>
<h3>휴대폰 알림이 안 떠요</h3>
<p>Android 9 미만은 ADB 로 알림을 못 띄워서, 휴대폰 화면 팝업(브라우저)으로 대신 보여 줍니다.</p>
<h3>한글 입력이 안 돼요</h3>
<p>ADB 기본 입력은 영어만 됩니다. <a href="https://github.com/senzhk/ADBKeyBoard" target="_blank">ADBKeyBoard</a> 앱을 설치해 키보드로 고르세요. (웹 크롤러의 입력 블록은 한글도 됩니다.)</p>
<h3>크롤러가 안 돼요</h3>
<p>PC 크롬의 <code>chrome://inspect</code> 가 같은 휴대폰에 연결되어 있으면 충돌할 수 있어요. 휴대폰 크롬을 한 번 열어 두면 더 잘 연결됩니다.</p>
<h3>그래도 안 되면</h3>
<p>도움말 메뉴 → 문제 신고, 또는 <a href="https://github.com/kimkisoo0505/adb-blocks/issues" target="_blank">GitHub 이슈</a>에 남겨 주세요.</p>`],
];

window.showHelp = function (id) {
  const nav = HELP.map(([k, t]) => `<a href="#" data-k="${k}">${t}</a>`).join('');
  modal('❓ 도움말', `<div class="helpWrap"><nav class="helpNav">${nav}</nav><div class="helpBody" id="helpBody"></div></div>`);
  const open = k => {
    const h = HELP.find(x => x[0] === k) || HELP[0];
    document.getElementById('helpBody').innerHTML = h[2];
    document.querySelectorAll('.helpNav a').forEach(a => a.classList.toggle('on', a.dataset.k === h[0]));
  };
  document.querySelectorAll('.helpNav a').forEach(a => a.onclick = e => { e.preventDefault(); open(a.dataset.k); });
  open(id || 'start');
};

window.showWelcome = async function (force) {
  if (!force && localStorage.getItem('adbblocks.welcomed')) return;
  const step = (n, html) => `<div class="step"><div class="num">${n}</div><div>${html}</div></div>`;
  const v = await modal('👋 ADB 블록 자동화에 오신 것을 환영합니다', `<div class="welcome">
    <p>휴대폰을 <b>블록을 끼워 맞추듯</b> 자동화하는 프로그램이에요. 코딩을 몰라도 괜찮아요.</p>
    ${step(1, '<b>휴대폰 연결</b> — USB 디버깅을 켜고 USB 로 연결하세요. 휴대폰에 뜨는 "허용"을 누르면 오른쪽에 휴대폰 화면이 나와요.')}
    ${step(2, '<b>블록 놓기</b> — 왼쪽 <b>⚡ 트리거</b>(언제?)를 꺼내고, 그 안에 하고 싶은 동작(무엇을?)을 끼우세요.')}
    ${step(3, '<b>실행</b> — 위의 <b>▶ 실행</b>(F5)을 누르세요. 아래 <b>실행 로그</b>에 진행 상황이 나와요.')}
    ${step('💡', '<b>✨ 예제</b>를 열어 보면 금방 감이 와요. 궁금할 땐 <b>❓ 도움말</b>(F1)이나 블록 <b>오른쪽 클릭 → 이 블록 설명</b>.')}
  </div>`, [{ text: '도움말 보기', value: 'help' }, { text: '예제 열기', value: 'ex' }, { text: '시작하기', cls: 'primary', value: 'ok' }]);
  localStorage.setItem('adbblocks.welcomed', '1');
  if (force && window.resetTips) resetTips(); // 숨긴 탭 설명도 다시 보이기
  if (v === 'help') showHelp('start');
  if (v === 'ex') document.getElementById('btnExamples').click();
};

// 블록 오른쪽 클릭 → "❓ 이 블록 설명"
window.registerBlockHelp = function () {
  try {
    Blockly.ContextMenuRegistry.registry.register({
      id: 'adb_block_help',
      scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
      displayText: '❓ 이 블록 설명',
      weight: -10,
      preconditionFn: () => 'enabled',
      callback: scope => {
        const b = scope.block;
        let tip = typeof b.tooltip === 'function' ? b.tooltip() : b.tooltip;
        const text = b.toString().replace(/\s+/g, ' ').trim();
        const kind = b.previousConnection || b.nextConnection ? '동작 블록 — 트리거 안에 끼워서 순서대로 실행합니다.'
          : b.outputConnection ? '값 블록 — 다른 블록의 빈칸에 끼워서 씁니다.'
          : b.getInput && b.getInput('DO') ? '트리거(모자) 블록 — 조건이 되면 안쪽 블록을 실행합니다.' : '';
        modal('❓ 블록 설명', `<p><b>${esc(text)}</b></p><p>${esc(kind)}</p>${tip ? `<p>${esc(tip)}</p>` : '<p class="hint">따로 적힌 설명이 없습니다. 이름 그대로 동작해요.</p>'}`);
      },
    });
  } catch (_) {}
};
