// 도움말: 도움말 센터, 처음 실행 안내, 카테고리 설명, 블록 설명 메뉴, 앱 이름 사전
'use strict';

// 블록 카테고리 맨 위에 보이는 한 줄 설명
window.CAT_HELP = {
  trigger: '💡 "언제?" — 꺼내서 안에 동작을 끼우세요',
  popup: '💡 휴대폰·PC 에 알림을 띄워요',
  app: '💡 앱 열기·닫기 (📦 앱 목록에서 끌어와도 돼요)',
  input: '💡 누르기·쓸기·입력 (좌표는 화면 탭에서 확인)',
  ui: '💡 버튼·글자·🖼 그림 찾아 누르기',
  screen: '💡 밝기·화면 켜기/끄기·캡처·녹화',
  net: '💡 와이파이·블루투스·소리',
  phone: '💡 전화·문자',
  info: '💡 휴대폰 값 읽기 → "만약" 과 함께',
  web: '💡 크롬으로 웹 내용 가져오기 (크롤러 탭)',
  sys: '💡 파일·셸 명령·웹 요청 (고급)',
  flow: '💡 기다리기·멈추기·🛡 오류 처리',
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
<li><b>⌨ 키보드 입력</b>: 화면을 한 번 클릭한 뒤 PC 키보드로 치면 휴대폰 입력칸에 들어갑니다. <b>한글도 됩니다</b>. Enter·Backspace·방향키 그대로, <b>Esc = 뒤로</b>, <b>Ctrl+V</b> = PC 클립보드 글자를 휴대폰에 입력. 마우스 휠로 위아래 스크롤.</li>
<li><b>📋 클립보드</b>: 휴대폰에서 복사한 글자를 PC 로 가져오거나, PC 글자를 휴대폰 클립보드로 보냅니다.</li>
<li><b>⚡ 빠른 키보드</b>: ADBKeyBoard 앱이 있으면 글자·지우기·엔터·방향키를 그 앱으로 보내 한 번에 약 0.2초로 반응합니다 (없으면 일반 명령, 약 0.8초). 처음 한 글자는 키보드를 바꾸느라 1~2초 걸리고, 6초 동안 안 치면 원래 키보드로 돌아가요.</li>
</ul>`],
  ['coord', '🎯 좌표 자동 입력', `
<h2>🎯 화면을 눌러 블록에 좌표 넣기</h2>
<ul>
<li>작업 공간에서 <b>탭 · 두 번 탭 · 길게 누르기 · 스와이프 · 좌표의 색 · 영역 글자 읽기 · 좌표 색 트리거</b> 블록을 한 번 누르면 (새로 꺼낸 블록도) 화면 위에 <b>🎯 '탭' 블록 선택됨</b> 이 보입니다.</li>
<li>그 상태에서 화면을 <b>클릭</b>하면 휴대폰은 눌리지 않고, 누른 곳의 좌표가 블록에 들어갑니다.</li>
<li><b>스와이프</b>는 화면을 <b>끌어서</b> 시작점→끝점과 걸린 시간이 들어가고, <b>영역 글자 읽기</b>는 끌어서 영역을 정합니다. <b>길게 누르기</b>는 누르고 있던 시간도 들어가요.</li>
<li><b>좌표 색 트리거</b>는 그 자리의 색까지 함께 들어갑니다.</li>
<li>다시 휴대폰을 조작하려면 <b>선택 해제</b>를 누르거나 작업 공간의 빈 곳을 누르세요.</li>
</ul>`],
  ['tasks', '📊 작업 관리자', `
<h2>📊 휴대폰 작업 관리자</h2>
<ul>
<li>오른쪽 <b>작업</b> 탭. CPU·메모리·배터리와 많이 쓰는 프로세스를 3초마다 보여 줍니다. <b>이 탭을 보고 있을 때만</b> 확인하므로 PC·휴대폰 부담이 거의 없어요.</li>
<li><b>앱만 보기</b>를 끄면 시스템 프로세스까지 모두 보입니다. CPU 순 / 메모리 순으로 정렬.</li>
<li><b>■</b> = 앱 강제 종료. <b>🧹 모든 앱 캐시 정리</b> = 모든 앱의 임시 파일을 지워 저장 공간 확보 (로그인 정보는 그대로).</li>
</ul>`],
  ['apps', '📦 앱 관리', `
<h2>📦 앱 설치 · 삭제 · 데이터 지우기</h2>
<ul>
<li>📦 앱 목록에서 앱 옆 <b>⋯</b> (또는 지금 화면 앱의 <b>⋯ 관리</b>) 를 누르면 버전·설치일과 함께 <b>열기 · 강제 종료 · 휴대폰 앱 정보 · 캐시 삭제 · 데이터 삭제 · 앱 삭제</b> 버튼이 나옵니다.</li>
<li><b>데이터 삭제</b> = 로그인·설정까지 처음 상태로. <b>캐시 삭제</b> = 임시 파일만 (Android 14 미만은 공용 저장소 쪽 캐시만 지워지는 앱이 있어요).</li>
<li><b>앱 설치</b>: 앱 목록 위의 <b>⬆ 설치</b> 버튼으로 APK 를 고르거나, <b>APK 파일을 앱 목록에 끌어다 놓으세요</b>. 이미 있으면 업데이트됩니다.</li>
<li>기본 앱(시스템 앱)은 완전히 지울 수 없어 <b>이 사용자에게서만 삭제</b>(숨김)됩니다.</li>
<li><b>다른 PC 에서 접속</b>한 경우에도 똑같이 됩니다 (설치할 APK 는 접속한 PC 에서 올림).</li>
<li>블록으로도: <b>📱 앱 → 앱 캐시 삭제 · 모든 앱 캐시 정리 · 앱 데이터 초기화 · 앱 삭제 · APK 설치</b>.</li>
</ul>`],
  ['macro', '⏺ 동작 기록', `
<h2>⏺ 동작 기록 — 터치하면 블록이 생겨요</h2>
<ol>
<li>화면 탭에서 <b>⏺ 동작 기록</b>을 누릅니다 (빨갛게 바뀜).</li>
<li>실시간 화면에서 평소처럼 휴대폰을 조작합니다. 탭·스와이프·길게 누르기·◁○▢ 버튼·키보드 입력이 모두 기록돼요.</li>
<li>동작 사이 시간도 <b>⏳ 기다리기</b> 블록으로 같이 들어갑니다.</li>
<li>다시 누르면 기록이 끝나고, 작업 공간에 <b>▶ 프로그램 시작할 때</b> 블록 안에 모두 들어가 있습니다. 바로 ▶ 실행으로 똑같이 따라 합니다.</li>
</ol>
<p class="hint">💡 좌표로 기록되므로 화면 배치가 바뀌면 틀어질 수 있어요. 중요한 버튼은 기록 후 <b>🖼 이미지 찾아 누르기</b>나 <b>글자 탭</b> 블록으로 바꾸면 더 튼튼합니다.</p>`],
  ['image', '🖼 이미지 찾기', `
<h2>🖼 이미지 찾기 — 그림을 찾아서 누르기</h2>
<p>글자가 없는 아이콘·게임 버튼도 <b>그림 자체</b>로 찾을 수 있어요. 위치가 바뀌어도 찾습니다.</p>
<ol>
<li>화면 탭에서 <b>✂ 이미지 잘라내기</b>를 누르고, 휴대폰 화면에서 찾고 싶은 버튼을 <b>마우스로 끌어 사각형</b>을 그립니다.</li>
<li>이름을 정하면 저장되고, <b>찾아 누르기 / 보이는가 / 보이면 실행</b> 블록을 바로 만들 수 있어요.</li>
<li>블록: <b>🔍 화면 요소 → 🖼 이미지 찾기</b>, 트리거: <b>⚡ → 🖼 화면에 이미지가 보이면</b>.</li>
</ol>
<ul>
<li><b>일치도</b>: 보통 80%. 비슷한 게 잘못 잡히면 90% 이상, 못 찾으면 70% 로.</li>
<li>버튼 테두리 안쪽만 작게 자르면 배경이 바뀌어도 잘 찾습니다. 단색(무늬 없는) 부분만 자르면 아무 데나 잡혀요.</li>
<li>해상도가 다른 휴대폰에서도 크기를 맞춰 찾습니다. 화면을 찍는 데 휴대폰에 따라 0.3~1초 걸려요.</li>
<li>저장 위치: 데이터 폴더의 <code>images</code> (🖼 버튼 → 폴더 열기).</li>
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
  ['multi', '📱 여러 기기·예약', `
<h2>📱 여러 기기에서 동시에 · ⏰ 예약 실행</h2>
<h3>여러 기기</h3>
<ul>
<li>▶ 실행 옆 메뉴에서 <b>연결된 모든 기기에서</b> 또는 <b>기기 골라서…</b>를 고르면 같은 블록이 휴대폰마다 따로 실행됩니다.</li>
<li>로그 앞에 <b>[기기 이름]</b>이 붙어 어느 폰에서 일어난 일인지 알 수 있어요.</li>
<li>위의 <b>실행 중</b> 표시를 누르면 지금 돌고 있는 목록이 나오고, 하나씩 멈출 수 있습니다.</li>
</ul>
<h3>📺 여러 기기 화면 한 번에 보기</h3>
<ul>
<li>위의 <b>📱 여러 기기</b> 를 누르면 연결된 휴대폰들의 실시간 화면이 바둑판처럼 나옵니다. 화면을 누르면 그 기기가 눌려요.</li>
<li><b>모든 기기 동시 조작</b>을 켜면 한 화면에서 누른 탭·스와이프·버튼이 다른 기기에도 똑같이 (해상도에 맞춰) 들어갑니다. 메인 화면에서 조작할 때도 적용돼요.</li>
<li><b>✔ 이 기기로</b> = 그 휴대폰을 메인 기기로 바꿉니다. 기기가 많으면 화질을 <b>빠름(480p)</b>으로 두세요.</li>
</ul>
<h3>여러 프로그램 동시에</h3>
<ul>
<li>예약 실행은 작업 공간과 따로 돌아가므로, 예) "알림 감시" 를 예약(프로그램 시작 시)으로 켜 두고 작업 공간에서 다른 걸 실행할 수 있어요.</li>
</ul>
<h3>⏰ 예약</h3>
<ul>
<li>위의 <b>⏰ 예약</b> → <b>지금 작업 공간을 예약에 추가</b>. 언제: <b>프로그램 시작할 때 / 매일 몇 시(요일 선택) / N분마다</b>.</li>
<li>예약은 블록을 저장한 그 순간의 내용으로 실행됩니다. 블록을 고쳤으면 예약 목록에서 <b>지금 블록으로 바꾸기</b>를 누르세요.</li>
<li>프로그램이 켜져 있어야 예약이 실행됩니다. 창을 닫아도 트레이에서 계속 돌아요. 설정의 <b>Windows 시작 시 자동 실행</b>을 켜면 PC 를 켤 때 조용히 시작됩니다.</li>
</ul>`],
  ['projects', '🔀 블록 옮기기', `
<h2>🔀 프로젝트끼리 블록 옮기기</h2>
<ul>
<li>블록을 <b>오른쪽 클릭 → 📤 다른 프로젝트로 복사…</b> : 저장된 다른 프로젝트(또는 새 프로젝트)에 그 블록을 넣습니다. 묶음 맨 위 블록이면 아래 블록까지 전부, 중간 블록이면 그 블록(안쪽 포함)만.</li>
<li>작업 공간 빈 곳 <b>오른쪽 클릭 → 📥 다른 프로젝트에서 블록 가져오기…</b>, 또는 <b>📂 열기</b> 목록의 <b>블록 가져오기</b> : 다른 프로젝트의 블록 묶음을 골라 지금 작업 공간에 <b>추가</b>합니다.</li>
<li>변수는 이름으로 이어집니다 (같은 이름이 있으면 그 변수, 없으면 새로 만듦).</li>
<li><b>Ctrl+C → 다른 프로젝트 열기 → Ctrl+V</b> 로도 옮길 수 있어요.</li>
</ul>`],
  ['errors', '🛡 오류 처리', `
<h2>🛡 오류 처리 — 실패해도 멈추지 않게</h2>
<ul>
<li><b>🛡 시도하기 / ⚠ 오류가 나면</b>: 안쪽에서 오류가 나면 프로그램을 멈추지 않고 '오류가 나면' 쪽을 실행합니다. <b>오류 내용</b> 블록으로 메시지를 볼 수 있어요.</li>
<li><b>🔁 실패하면 N번까지 다시 시도</b>: 안쪽이 실패하면 잠깐 쉬고 처음부터 다시. 끝까지 실패하면 오류.</li>
<li><b>찾지 못하면 오류로 처리 켜기</b>: 원래 글자·버튼·이미지를 못 찾으면 경고만 하고 넘어가요. 켜면 오류가 나서 위 두 블록으로 다룰 수 있어요.</li>
<li><b>❗ 오류 내기</b>: 원하는 화면이 아닐 때 직접 오류를 내서 다시 시도하게 만들 수 있어요.</li>
</ul>
<p>예) 🔁 3번까지 다시 시도 { 찾지 못하면 오류 켜기 → 앱 열기 → 이미지 "로그인" 찾아 누르기 }</p>`],
  ['files', '📁 휴대폰 파일', `
<h2>📁 휴대폰 파일 탐색기</h2>
<ul>
<li>오른쪽 <b>파일</b> 탭. 폴더는 더블클릭, ⬆ 로 위 폴더.</li>
<li>파일 옆 <b>⬇</b> = PC 로 받기, <b>🗑</b> = 삭제. 사진은 미리보기가 나와요.</li>
<li><b>PC 의 파일을 목록 위에 끌어다 놓으면</b> 지금 폴더로 보내집니다 (또는 ⬆ PC 파일 보내기).</li>
<li>Android 11+ 는 <code>Android/data</code> 같은 다른 앱 폴더가 막혀 있을 수 있어요.</li>
</ul>`],
  ['messenger', '📨 메신저 알림', `
<h2>📨 텔레그램·디스코드로 알림 받기</h2>
<h3>텔레그램</h3>
<ol>
<li>텔레그램에서 <b>@BotFather</b> 에게 <code>/newbot</code> → 봇을 만들고 <b>토큰</b>을 복사합니다.</li>
<li>만든 봇에게 아무 메시지나 한 번 보냅니다.</li>
<li>⚙ 설정 → 메신저 알림에 토큰을 넣고 <b>채팅 ID 찾기</b> → <b>테스트</b>.</li>
</ol>
<h3>디스코드</h3>
<ol>
<li>디스코드 채널 설정 → 연동 → <b>웹후크</b> → 새 웹후크 → <b>URL 복사</b>.</li>
<li>⚙ 설정 → 메신저 알림에 붙여넣고 <b>테스트</b>.</li>
</ol>
<p>블록: <b>💬 팝업·알림 → 📨 메신저로 보내기</b>. "+ 화면 캡처" 를 고르면 휴대폰 화면 사진도 함께 갑니다.</p>`],
  ['compat', '🤖 안드로이드 버전별 지원', () => Compat.compatHtml(Compat.sdk)],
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
<p>입력칸을 먼저 눌러 커서를 둔 뒤 입력하세요. 한글 입력 방법은 자동으로 고릅니다.</p>
<ul><li>휴대폰에 <a href="https://github.com/senzhk/ADBKeyBoard" target="_blank">ADBKeyBoard</a> 앱이 있으면 그것으로 입력합니다 (가장 빠름, 클립보드를 건드리지 않음). 입력하는 동안만 잠깐 ADBKeyBoard 로 바뀌고, 4초 동안 입력이 없으면 원래 키보드로 돌아옵니다.</li>
<li>없으면 클립보드에 넣고 붙여넣습니다 (Android 7+, 설치 필요 없음).</li></ul>
<p>설치: ADBKeyBoard 저장소의 ADBKeyboard.apk 를 받아 <b>파일</b> 탭이나 "APK 설치" 블록으로 설치한 뒤, 셸 탭에서 <code>ime enable com.android.adbkeyboard/.AdbIME</code> (기본 키보드로 바꿀 필요는 없음).</p>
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
    document.getElementById('helpBody').innerHTML = typeof h[2] === 'function' ? h[2]() : h[2];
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
        const cp = window.Compat && Compat.sdk ? Compat.compatFor(b.type, Compat.sdk) : null;
        modal('❓ 블록 설명', `<p><b>${esc(text)}</b></p><p>${esc(kind)}</p>${cp ? `<div class="note">${cp.level === 'no' ? '⛔' : '⚠'} ${esc(Compat.name(Compat.sdk))}: ${esc(cp.note)}</div>` : ''}${tip ? `<p>${esc(tip)}</p>` : '<p class="hint">따로 적힌 설명이 없습니다. 이름 그대로 동작해요.</p>'}`);
      },
    });
  } catch (_) {}
};
