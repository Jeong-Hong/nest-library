# Eagle 4.0.0 기능 재구현용 정적 조사

조사일: 2026-10-11. 범위는 `C:\Program Files\Eagle\resources\app.asar`의 설치 리소스와 분석용 텍스트 사본이다. Eagle 프로세스를 실행·연결하지 않았고 사용자 라이브러리·설정은 읽지 않았다. 이 문서는 원본 코드를 새 앱에 복사하는 지침이 아니라 기능 사양을 새 코드로 작성하기 위한 관찰 기록이다.

## 출처와 근거

| 근거 | 식별자 / 해시 | 범위 |
|---|---|---|
| 원본 ASAR | SHA-256 `a33a48f247c97521903496a27d8f4cdbfc286ef194bcd83b5bfa4ce8b8b173a2` | 설치 패키지 |
| REA artifact inspection | `ev_c85fdf5378a2bf1e48f92a2bd19951be22c52724ba057f2a568835b7d08ce878` | 형식과 분석 후보 |
| REA inventory | `ev_6c103f20e0afc38489758dbd73eba5614c4c265418088c769e9c30e8be68cf9a` | 8,733 노드 / 12,099 occurrence |
| REA bounded JavaScript AST | `ev_49353363763783bfbc838dc0f60e013465890fdc56e1f24f0411adf9af1eeaa5` | 선택한 47 텍스트 파일, 40 JS, AST 59,172 노드, parse failure 0 |
| 분석 사본 디렉터리 | SHA-256 `deeae2821c5247b116d3d9f7bc425c39278a7c8a0653057576ff142ab9579dd4` | 아래 기능 관련 파일만 포함; 전체 앱이 아님 |

파일별 원본 member 경로·바이트 수·SHA-256은 `extraction-provenance.json`, 간결한 REA 요약은 `rea-summary.json`, 완전한 REA 결과는 `rea-static-absolute.json`에 있다. 이 분석 자료의 extracted text는 임시 조사 전용이며 앱 `src`에 포함하면 안 된다. 설치 package.json은 `version=4.0.0`, `buildVersion=20260401`, `buildNumber=23`을 선언한다. 이는 설치 선언이며 실제 실행 엔진 버전을 확인한 것은 아니다.

## 기능별 관찰과 구현 사양

아래의 “관찰”은 읽을 수 있는 설치 텍스트와 AST에 해당 문법·상태 변경이 있다는 뜻이다. 실행 여부와 전체 동작 일치는 확인하지 않았다. 기능별 출처는 `feature-matrix.json`에 파일 해시와 함께 기록했다.

### 라이브러리와 파일

관찰: Item 모델은 `id`, `name`, `ext`, `width`, `height`, `url`, `annotation`, `tags[]`, `folders[]`, `palettes`, `size`, `star`, `isDeleted`, imported/modified 시각, comments, thumbnail/preview 플래그를 가진다. 태그는 이름 문자열, 폴더는 ID로 연결된다. 파일은 논리적으로 여러 폴더에 동시에 속할 수 있다. `moveToTrash()`는 `isDeleted=true`로 저장을 요청한다.

관찰: 원본 모델의 경로 계산은 `<library>/images/<id>.info/<name>.<ext>`, thumbnail `<name>_thumbnail.png`, metadata `metadata.json`을 사용한다. 라이브러리 선택기는 `.library` 이름·경로·열림 상태를 표시하고 create/load/reload/merge 및 pinned/history 경로를 관리하는 UI를 선언한다.

재구현 사양: 새 앱은 독립 라이브러리 포맷과 전용 데이터 경로를 사용한다. 가져오기는 선택된 파일을 앱 소유 저장소로 복사하고 원본을 수정하지 않는다. 파일 표시명과 저장명은 분리하여 이름 변경으로 데이터가 손실되지 않도록 한다. 휴지통은 논리 상태로 처리하고 복원을 제공한다. 이는 안전한 새 앱 설계이며 Eagle 파일 포맷 호환을 주장하지 않는다.

미해결: 실제 원본 라이브러리 로딩·저장·충돌 복구·merge 알고리즘, 캐시/인덱스 갱신, import 실패 복구, 원본과 완전히 같은 디스크 포맷은 확인하지 않았다. 사용자 라이브러리를 읽지 않았으므로 해당 자료에 대한 변환/호환 테스트도 없다.

### 폴더와 태그

관찰: Folder 모델은 children/parent 트리, name/description/icon/iconColor/생성시각을 가진다. 아이콘 색상 8개(red, orange, yellow, green, aqua, blue, purple, pink)를 열거한다. parent 자신 지정은 모델 setter에서 거부한다. add-to-folder UI는 여러 선택 폴더에 item 폴더 ID를 추가하고, 선택 해제된 기존 membership은 제거한다. 옵션에 따라 현재 폴더 membership만 제거한다. 폴더 `extendTags`가 있을 때 추가 분류 시 해당 태그를 중복 없이 부여한다. 폴더에 다시 배치한 항목은 `isDeleted=false`가 되는 문법도 있다.

관찰: Tag 모델은 name, groups, color, count, recent/starred 조회와 source→target merge 요청을 제공한다. TagGroup 모델은 name/color/tags/id/description과 태그 중복 제거를 가진다. 태그 팝업과 필터 패널을 위한 별도 UI가 있다.

재구현 사양: 폴더 트리 CRUD·다중 membership·선택 항목 일괄 분류·폴더별 확장 태그를 지원한다. 태그는 항목에서 중복 없이 저장하고 집계·rename/merge·그룹을 별도 관리한다. 폴더 삭제 시 하위 폴더/항목 membership 처리 정책은 원본 동작 확인 전 명시적 설계 결정으로 남긴다.

미해결: folder.save 실제 백엔드, 모든 ancestor cycle 검증, 폴더 삭제 영향, 태그 rename/merge 실제 항목 갱신과 대소문자 동일성. 폴더 잠금 UI는 존재하지만 보안 저장·암호화 기능으로 확인되지 않았으며 1차 구현에 포함하지 않는다.

### 검색과 필터

관찰: quick-search UI는 FOLDERS / TAGS / SMARTFOLDERS / ITEMS 모드를 선언한다. `searchFilterForQuickSeach()`는 검색어를 소문자로 바꾸고 공백으로 나누며 모든 term이 맞아야 통과한다. `-term`은 전체 검색 대상 텍스트에 있으면 거부한다. 따옴표로 둘러싼 단일 term은 이름 전체 또는 공백·쉼표·세미콜론 등으로 나눈 이름 단어와 비교한다. 이 코드의 tokenizer는 공백을 먼저 분리하므로 여러 단어를 포함한 따옴표 phrase 동작을 보장하지 않는다.

관찰: 선택 가능한 검색 scope는 이름, 확장자, URL, 메모(annotation), comments, 태그, 폴더 이름/설명이며 추가 텍스트·카메라 metadata도 읽는다. URL inclusion은 별도의 부모 scope keyword 길이 조건을 참조하므로 본 기능과 정확히 같은 입력에서 적용되는지는 미확인이다. 폴더/라이브러리 이름 검색에는 fuzzy match, 중국어 간체/번체, pinyin 관련 코드가 있다.

관찰: 필터 상태 정의에는 type 포함/제외, tag 없음/포함/제외, folder 포함/제외, rating 0–5, shape, 색/회색, width/height 범위, 파일 크기(kb/mb), duration, import 날짜, modified 날짜, 메모/comments/URL 있음/없음/keyword, font activation, BPM, camera가 있다. tagFilterLogic/folderFilterLogic의 초기 선언은 OR이다. image/semantic은 주석에 Eagle 5.0으로 표시되어 있어 설치 버전의 활성 기능으로 단정하지 않는다.

재구현 사양: 이름/태그/메모/URL/폴더를 하나의 검색 필드로 조회하고 공백 term AND 및 `-term` 제외를 제공한다. 형식·별점·태그·폴더·해상도·크기 범위 필터부터 구현한다. 따옴표 phrase 파서는 독립적으로 설계하고 원본보다 넓게 지원할 경우 사양 차이를 기록한다.

미해결: 원본 일반 검색의 실제 핸들러는 이 bounded tree에 없다. quick-search와 일반 검색이 동일한 구현이라는 증거가 없다. 모든 locale 정규화, 정렬 tie-break, 대규모 검색 성능은 미확인이다.

### 스마트 폴더

관찰: 조건 그룹은 `rules[]`, `match=AND|OR`, `boolean=TRUE|FALSE`를 선언한다. 플러그인 schema는 최대 30 conditions와 condition별 30 rules를 검증한다. create/update handler는 트리·mappings에 넣고 count 계산·sidebar 갱신·saveFolder를 호출한다. getItems handler는 `isDeleted` 항목을 제외한 후 `existInSmartFilter`를 호출한다. 선택적인 orderBy/fields projection도 존재한다.

관찰: rule schema는 다음 계열을 제공한다.

- 문자열: name/url/annotation/comments/camera/folderName; equal/startWith/endWith/contain/uncontain/empty/not-empty/regex.
- 숫자: width/height/ISO/aperture/focalLength/shutter/BPM; =, >=, <=, >, <, between.
- 단위 숫자: fileSize(kb/mb), duration(s/m/h).
- 날짜: createTime/mtime/btime/timestamp; on/before/after/between/within.
- 집합: tags/folders; union(하나 이상), intersection(전부 포함), equal(동일 집합), identity(교집합 없음), empty/not-empty.
- 특수: type(equal/unequal), rating, shape, color, font activation.

관찰: 읽을 수 있는 rule-match 함수는 name/url/annotation 소문자 비교, 숫자 inclusive between, fileSize를 1024 또는 1024²로 환산한다. shape는 정사각형/가로/세로 및 비율 2.5 이상 panorama 분류를 선언한다. regex 오류는 false로 반환한다.

재구현 사양: 저장된 query 규칙을 항목 집합에 동적으로 평가하여 manual folder membership과 분리한다. 이름·태그·형식·별점·크기/해상도 기반 rule 및 AND/OR부터 구현한다.

미해결: 그룹 간 최종 조합 및 ancestor smart folder 영향은 `existInSmartFilter`의 실제 본체를 아직 확인하지 못했다. 원본 전체 스마트 폴더 평가기와 동등성은 미확인이다. 숫자·날짜 edge case에 보이는 잠재적 이상 동작은 그대로 재현할 필요 없이 새 앱 사양으로 결정해야 한다.

### 중복·유사 파일

관찰: exact duplicate 함수는 size가 같은 항목들을 먼저 묶고 size=0은 제외한다. 4 KiB 미만은 전체 bytes MD5, 그 이상은 앞·중간·뒤 각각 4 KiB를 합쳐 MD5를 계산한다. 따라서 이름은 “동일 파일”이지만 큰 파일은 전체 내용 동일성을 증명하는 검사가 아니다.

관찰: similar 함수는 jpg/png/jpeg/webp/avif/bmp/heic/heif/jfif/jxl 및 128 MiB 미만을 대상으로 thumbnail 또는 raw image의 40×40 sampling fingerprint를 만든다. worker는 aspect ratio 차이 ≤0.1, `1-HammingDistance/fingerprintLength >= similarity`를 검사한다. UI 초기 similarity는 0.8이고 취소/진행률/결과 그룹을 선언한다.

재구현 사양: 1차 앱의 exact duplicate는 전체 파일 SHA-256으로 계산하여 확실한 동일성으로 묶는다. 이는 원본 sampled MD5와 다른 의도적인 설계 선택이다. 유사 이미지 검색은 별도 향후 작업으로 남기고 SHA-256 중복을 “유사 이미지”로 표시하지 않는다.

미해결: 기존 thumbnail·pHash 결과와 일치 여부, worker partition/grouping edge case, 큰 라이브러리 실행 시간, 가져오기 중 duplicate 정책의 실제 백엔드는 미확인이다.

### 화면과 미리보기

관찰: index.html은 좌측 resize 가능한 library/sidebar, 일반 폴더/스마트 폴더/quick access, all/unfiled/untagged/recent/random/alltags/trash 항목, 중앙 결과, 우측 inspector를 선언한다. grid/justified/waterfall/list 단축키가 선언되어 있다. Space 기본 동작은 preview, Windows rename F2, Delete 휴지통, Shift+Delete 폴더 membership 제거, Ctrl+J quick search, Ctrl+Shift+N 폴더 생성의 선언을 확인했다.

관찰: preview HTML은 기본 image/SVG, GIF 특수 플레이어, RAW, PDF, txt editor, font, URL/html/mhtml webview, video(Video.js 또는 mpv), 3D viewer, native/custom/plugin 경로를 선언한다. preview-window.js는 fit/actual zoom 관련 상태, default app 열기, Explorer 표시, file path copy, 다음/이전 항목 및 별도 창 관련 IPC를 사용한다.

재구현 사양: 같은 삼분할 정보 구조와 dark theme, grid/list·thumbnail 크기 조절, metadata inspector, image/SVG·지원되는 audio/video·text/PDF preview를 먼저 구축한다. 원본 아이콘/로고/문자열/스타일시트는 앱에 복사하지 않고 새 UI 리소스를 만든다.

미해결: 원본 앱을 띄우지 않았으므로 pixel 위치·색·선택 gesture·focus·window lifecycle은 실제 UI와 비교하지 않았다. RAW/PSD/AI/3D/font/native codecs/plugin/browser capture 호환과 모든 format 지원은 별도 작업이다.

#### 정적 치수 선언

추가로 CSS 3개만 분석용 `css-read`에 추출했다. 파일별 해시는 `css-provenance.json`, 문법 위치는 `css-observations.json`에 있다. REA AST 대상 디렉터리는 바꾸지 않았다. CSS metric은 로컬 텍스트 파싱 관찰이며 REA 런타임 측정이 아니다. `app/css/app.css`는 minified line 1이고 SHA-256은 `a8c57939eee15abfaa8ce91faa7068487798abcb44a7d6fc829d6e6ed6443f7a`다. 아래 offset은 해당 UTF-8 파일을 문자열로 디코딩한 후 0-based UTF-16 코드 단위의 CSS rule 시작 위치다.

| Selector | offset | 정적 선언 |
|---|---:|---|
| `.sidebar` | 53580 | width 300px, fixed left |
| `.sidebar .sidebar-header` | 56104 | height 48px, padding-right 12px |
| `.sidebar-item-container .item` | 67234 | height/line-height 26px, font-size 13px |
| `.sidebar-item-container .item.depth-1` | 67574 | left 20px; 다음 depth마다 20px 증가 |
| `.inspector` | 92590 | width 250px, fixed right |
| `.content-panel .toolbar .right input[type=search]` | 153692 | width 160px, height 32px, font-size 13px, radius 6px |
| `.sidebar .sidebar-footer input[type=search]` | 62508 | height 28px, font-size 12px, radius 6px |
| `.box-container.grid-layout .box .thumbnail` | 222275 | height calc(100% - 53px) |

`index.html` line 78은 sidebar width를 `containerSize.sidebar` inline 값으로 설정하고 line 147은 sidebar row virtualization의 27px 입력을 선언한다. search width는 다른 CSS/media rule로 재정의될 수 있다. 실제 좌우 pane 크기·zoom·font rendering·thumbnail size를 위 숫자로 확정하지 않는다. 1차 새 앱의 치수는 이 관찰을 참고하되 독립 CSS로 작성하고, 실제 UI 비교는 별도 검증 항목으로 남긴다.

## 완료 판단과 다음 단계

이번 조사로 폴더/태그/검색/스마트 폴더/중복/미리보기의 독립 구현에 필요한 최소 기능 사양과 출처를 확보했다. 정적 조사 범위는 부분 완료이며 모든 기능 재현 완료로 해석하면 안 된다. `feature-matrix.json`의 implementation_status는 모두 pending이다. 원본 `core.jsc`/`main.jsc`, 누락된 main IPC handlers, resource constrained semantics가 남아 있다. 새 앱의 기능 테스트는 독립 합성 샘플로 수행하고 원본 사용자 라이브러리에 대한 자동 접근 경로는 추가하지 않는다.
