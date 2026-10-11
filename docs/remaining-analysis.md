# Eagle 남은 기능: 두 번째 정적 조사

2026-10-11. 대상은 설치 선언 Eagle 4.0.0의 `C:\Program Files\Eagle\resources\app.asar`(SHA-256 `a33a48f247c97521903496a27d8f4cdbfc286ef194bcd83b5bfa4ce8b8b173a2`)이다. 설치 프로그램과 사용자 라이브러리·설정을 변경하거나 실행하지 않았다. 이전 47파일 근거를 재사용하고, 미해결 질문에 필요한 18개 패키지 member만 추가로 추출했다. 추출 코드는 조사 전용이며 새 앱 소스·배포물에 포함하지 않는다.

이 문서는 `analysis.md`의 폴더 삭제, 태그 rename/merge, 일반 검색, 스마트 조건 조합에 대한 기존 미해결 사항을 보완한다. `feature-matrix.json`과 앱 구현은 변경하지 않았다. **관찰**은 설치된 텍스트의 문법·연산을 읽은 결과이며 실제 실행 관찰이 아니다. **추론**은 독립 구현 방안, **미확인**은 이 조사 경계에서 답하지 못한 부분이다.

## 재사용 가능한 근거

- 원본 REA inventory: `ev_6c103f20e0afc38489758dbd73eba5614c4c265418088c769e9c30e8be68cf9a`.
- 초기 47파일 AST: `ev_49353363763783bfbc838dc0f60e013465890fdc56e1f24f0411adf9af1eeaa5`.
- 추가 AST: `ev_aa7242edba07bcf53ba7a321813b106f0af283b08e1dbe7e7b9278aada5c7d27`. 84개 작은 JS 사본·완전한 함수 조각, 243302바이트, AST 25933노드, parse failure 0. 조사 입력 디렉터리 digest `5e16923ed544a2b42d813a3fb77736d9001900fc384f030ef349f245fada65fa`.
- 완전한 결과 `remaining-rea.json`, 파일 SHA-256 `8aed7e58b90a399c4af78dad0f9276cf294963cf55b29990defa39f80bfddc3e`; 간결한 `remaining-rea-summary.json`.
- `remaining-slice-provenance.json`은 원본 bundle 줄 번호·UTF-16 offset·원본 SHA·각 조각 SHA를 연결한다. 조각은 원본 lexical scope를 잃으므로 호출 도달성·동적 IPC·실제 등록은 증명하지 않는다.
- 읽을 수 있는 bundle 전체는 Babel 복구 parser로 위치를 잡았다. 기존 중복 선언 flatpickr/onDragLeaveSidebar/guid 및 reserved-word protected 때문에 전체 parse는 복구 상태였으나 선택한 조각은 REA에서 모두 파싱됐다. 새 결과에서 unresolved 외부 imports/main handlers는 부재 증명이 아니다.

아래 bundle 줄 번호는 모두 `app/app.bundle.js`, SHA-256 `ea58ae379d5852d77c6702a9c5c9562664d5f69ffddfc41316b5703772d1da6b`에 대한 1-based 번호이다. 룰 계산 함수는 초기 `text/app/js/rule-match.js`, SHA-256 `2c085045e46e806294efcbc370f667e2262a3a83b4b8ab19c79c758a1be54d09`로 검증한다.

## 폴더: 자동 태그·정렬·삭제

**관찰 — 자동 태그.** bundle L32082–32101의 getExtendTags는 현재 folder.tags를 먼저 모으고 parent.tags가 있으면 조상으로 올라가며 unique().reverse()를 반환한다. 태그 배열이 없는 조상을 만나면 traversal이 끝난다. 자동 태그 설정 저장(L74273–74324)은 폴더 및 모든 하위 폴더 항목의 tags에 새 폴더 태그를 union으로 소급 추가한다. 설정에서 기존 태그를 빼더라도 항목 태그를 제거하는 문법은 없다. raw 전체를 돌며 삭제 상태를 제외하지 않는다. 최초 분류·import 경로에서는 extendTags를 추가하는 별도 기존 코드가 있다.

**추론.** 독립 앱에서 폴더 자동 태그는 가져오기/분류 때 적용하고 설정 변경 시 하위 포함 기존 항목에 추가한다. 제거 설정은 앞으로의 자동 부여만 바꾸는 규칙으로 표현할 수 있다. 원본 태그 문자열에는 수동/자동 출처 구분이 없으므로 자동 제거를 도입하면 기존 방식과 달라진다.

**관찰 — 폴더별 정렬.** sortData(L21747–21865)는 이름·확장자·첫 태그를 numeric/base Intl.Collator로 비교한다. 해상도=width×height, 크기=size, 별점=star||0, 길이=duration||0이며 IMPORT/MTIME/BTIME은 시각과 fallback을 쓴다. MANUAL은 item.order[folderId] 또는 modificationTime을 문자열로 비교한다. filterData 말미는 폴더 또는 스마트 폴더의 orderBy/sortIncrease를 우선한다. drag/drop L54000–54229는 선택 항목을 화면 순서로 정렬하고 이웃 order 사이 BigNumber 값을 부여하여 현재 폴더의 순서만 바꾼다. 위치 값이 중복되면 미세한 차이를 재부여한다.

**추론.** 독립 앱은 폴더별 item-ID 순서 배열/정수 rank를 써도 사용자 수준의 수동 정렬을 재현할 수 있다. BigNumber 문자열과 Eagle 디스크 형식 일치는 필요하지 않다. Intl.Collator·ascending 기본값 차이는 문서화한다.

**관찰 — 삭제.** removeFolder(L42104–42258)는 트리에서 대상과 하위를 제거하고 모든 raw 항목에서 그 폴더 ID membership만 뺀다. isDeleteImages 옵션이 참이고 제거 직전 해당 항목의 폴더 membership가 마지막 하나면 isDeleted=true가 된다. 다른 바깥 폴더 membership이 있으면 항목을 보존한다. 하위 폴더 ID도 순차 처리하며 QuickAccess 참조를 정리한다. 이 함수 자체는 실파일 영구 삭제가 아니다. saveFolder(L42453–42532)는 일반/스마트 트리·그룹·quickAccess와 libraryDir를 folders-change IPC로 전달한다.

**추론.** 기본 폴더 삭제는 분류 해제, 별도 옵션은 마지막 소속을 잃는 항목의 soft-trash가 적합하다. 하위 트리 수집·membership 일괄 제거는 한 번의 원자적 독립 JSON 저장으로 구현할 수 있다.

**미확인.** 원본 IPC의 실제 disk transaction/동시 수정/실패 복구, 모든 tree cycle 방어, undo 재시작 후 유지 여부, main의 libraryDir 검증은 조사하지 않았다. 잠금 폴더 UI를 암호화 저장으로 단정하지 않는다.

## 태그 그룹·전체 이름 변경·병합

**관찰.** TagManager.addTagsToGroup(L48309–48337)는 중복 없는 그룹 tags를 관리한다. duplicateMode=false일 때 이전 그룹들에서 membership를 제거해 이동하고 true일 때 기존 소속을 유지한다. moveTagsToGroup(L48339–48366)은 기존 그룹을 제거한다. removeTagsFromGroup(L48368–48391)은 그룹 소속만 바꾼다. removeGroup(L48280–48307)은 기본적으로 항목 태그를 유지하며, isRemoveTags=true일 때 removeTagsPermanently(L47843–47867)를 통해 raw 전체 항목의 해당 태그도 제거한다. 그룹 저장은 saveFolder 경로에 연결된다.

**관찰.** 단일 editTag(L45586–45754)는 이름 문자열을 raw 항목 태그, 그룹 태그, historyTags, 일반 폴더 자동 태그, 스마트 폴더 property=tags의 rule.value에서 치환하고 중복을 제거한다. raw 순회에 isDeleted 제외가 없으므로 삭제 항목의 참조도 후보이다. 기존 태그 이름을 목적지로 쓰면 같은 항목 내 태그는 하나로 합쳐진다. 다중 태그 병합 메뉴(L45910)는 2–5개 선택일 때 활성화하며 callback L45944–46073은 같은 종류의 참조를 새 이름으로 합친다. batch rename(L77607–77731)은 format 또는 find/replace/regex 및 case 변환 후 항목·그룹·일반 폴더·스마트 태그 규칙에 old→new map을 적용한다.

**추론.** 새 앱은 rename/merge를 하나의 저장 transaction으로 처리하고 active/trash 항목, 그룹, 폴더 기본 태그, 모든 tag-valued smart rules를 함께 갱신해야 끊어진 참조가 생기지 않는다. 일괄 rename은 먼저 충돌 map을 만들고 결과를 검토할 수 있어야 한다. tag group membership의 복사/이동을 명시적으로 제공할 수 있다.

**미확인.** 이 이름 변경 경로에서 starredTags의 직접 갱신은 확인하지 못했다. 다른 recalculation 효과가 있는지는 실행/외부 scope 문제로 남긴다. 대소문자 동일 태그의 전역 통합 정책과 undo의 지속성도 미확인이다. 원본 문자열 비교는 대부분 indexOf/===이며 case folding을 추가하면 독립 설계 차이다.

## 일반 검색·스마트 폴더·필터

**관찰 — 검색.** 일반 검색은 이전 quick-search와 다른 parser다. parseKeywordsWithOR(L29406–29562)는 공백 AND, OR/or 또는 ||, 괄호, 작은/큰따옴표 token을 읽고 표현식을 배열로 flatten한다. convertToRegexGroup(L29270–29380)는 positive AND·OR 그룹과 -term 제외를 만들고 regex 문자를 escape하며 간체/번체 variant를 후보로 넣는다. matchWithRegexGroup(L29383–29403)는 AND를 모두, OR 배열별 한 개 이상, 제외를 아무것도 맞지 않아야 통과시킨다. quoted content는 regex 변환 때 따옴표를 제거하여 phrase를 substring으로 처리한다. 괄호 OR 내부 AND는 space로 이어붙이므로 완전한 임의 Boolean tree evaluator와 같다고 보장하지 않는다.

searchFilter(L32236–32335)는 선택 scope의 이름·확장자·URL(검색어 길이 ≥2)·메모·comments·태그·폴더 이름/설명·image.text·camera·font metadata 등을 조합한다. regex group이 실패해도 전체 raw keyword substring fallback이 있기에 복잡한 Boolean 의미를 그대로 재현한다고 주장하지 않는다.

**추론.** 독립 parser는 AND/OR/괄호/phrase/-term을 명시적으로 정의하고 직접 평가하는 것이 검증 가능하다. 한글·영문 우선, 선택적인 중국어 변환은 별도 기능이다. 기존 간단한 AND/-term 구현과 이번 확장 스펙의 차이는 backlog에 남긴다.

**관찰 — 스마트 조건.** existInSmartFilter(L32145–32168)는 **조건 그룹끼리 AND**, 각 그룹 내부 rules는 condition.match=AND/OR(L32199–32227), boolean=FALSE이면 그룹 전체 negate, parent 스마트 폴더가 있으면 그 parent도 재귀적으로 만족해야 한다. 빈 rules 그룹은 loop 없이 true를 반환하고 FALSE이면 false다. 조건 schema UI와 evaluator를 함께 봐야 한다.

| 필드 | 관찰된 계산 | 근거 |
|---|---|---|
| name/folderName/url/annotation/comments | equal/startWith/endWith/contain/uncontain/empty/not-empty/regex. name/url/annotation은 소문자화; comments는 annotation을 이어붙임 | rule-match.js L1–95, L418–469 |
| tags/folders | intersection=모든 값 포함, union=한 개 이상, equal=정확한 집합, identity=모든 후보와 비중첩, empty/not-empty | L471–567 |
| width/height/size/duration/BPM | =,>,≥,<,≤,between inclusive. 크기 kb=1024, 나머지 mb=1024²; 시간 s/m/h | L97–299 |
| createTime/mtime/btime/RAW timestamp | on=local same day, before ≤ 지정시각+24h, after ≥, between 끝+24h 포함, within=days relative now. mtime/btime fallback은 modificationTime | L301–404, L1006–1036 |
| type/rating | ext/group equal/unequal; 영상·음성·font·office·URL provider grouping. 별점 선택/같음/다름, none 분기 | L569–672 |
| shape/color | square/portrait/landscape와 panorama ratio≥2.5; custom ratio exact. palette·Lab DeltaE 기준/회색 RGB 채널 차이 | L674–841 |
| camera/ISO/aperture/focalLength/shutter | rawMetas 값에 문자열/숫자 비교; missing metadata는 대체로 불일치 | L843–1004 |
| fontActivated | postScriptName+ext를 installedFonts mapping으로 조회 | L1038–1058 |

원본에는 rating none coercion, empty tags/folders 미묘한 차이, prefix/suffix가 regex escape 없이 처리되는 표현이 있다. 이를 의도된 UX 규칙으로 단정하거나 버그까지 복제할 필요는 없다. 새 앱은 지원 필드/단위/결측값/빈 그룹과 날짜 경계를 고정하여 테스트한다.

**관찰 — 필터.** filterData(L27708–28559)는 타입/날짜/수치/메모/색/검색 후 tag/folder filter를 적용하는 연속 AND stage다. 선택 날짜 preset은 그 stage 안에서 OR, 월 선택은 year/month mapping이다. 파일 크기·길이·해상도 범위는 inclusive; 댓글·메모·URL의 쉼표 keyword는 모두 포함해야 한다. shape의 일반/파노라마/정확 비율과 rating 0–5, font activation, RAW camera가 있다.

태그/폴더 AND는 includes 전부+excludes 아무것도 없음이며 EQUAL은 항목 집합의 개수까지 맞춘다. **OR 모드의 includes/excludes 결합은 포함 중 하나가 맞음 OR 제외 중 아무것도 맞지 않음**이다. 두 목록을 함께 쓰면 보통 기대하는 포함 AND 제외보다 넓어진다. NoFolders special sentinel과 no tags를 별도 처리한다. mtime.range stage에 import.range를 참조하는 텍스트도 있으므로 날짜 구현에 그대로 복사하지 않는다.

image/semantic stage는 eagle.aiSearch의 searchByItemId/searchByBase64/searchByText 비동기 반환 score로 필터/정렬한다. 실제 모델·index·정확도·활성 가능 여부는 확인하지 않았다. 설치 선언과 향후 코드 주석이 섞이므로 배포된 활성 기능이라고 결론내리지 않는다.

**미확인.** 실제 검색 UI에서 설정 값 전달/언어 variant/복잡한 괄호 모서리 사례의 결과, 색 palette 생성 동일성, installed-font 목록 생성, AI 검색 engine/index/성능은 남았다. 사용자 데이터 없이 실행 동등성을 주장할 수 없다.

## 특수 미리보기와 bytecode/native 경계

| 범위 | 관찰 | 독립 구현의 경계 |
|---|---|---|
| PDF | thumbs/pdf.js L82 이후 pdf.js+worker로 첫 페이지를 scale=1 canvas에 그려 PNG; Windows 실패 시 EdgeJS.Magick fallback | 별도 npm pdf.js 배포본으로 구현 가능. PDF 전체 Viewer/annotation는 추가 작업 |
| PSD/PSB/AI 등 | psd.js Windows size1024, ai.js size1440으로 magick; utils/magick.js가 EdgeJS.Magick 호출 | 독립 PSD composite decoder/thumbnail provider 필요. Eagle DLL을 가져오지 않음 |
| Windows native/Office | nativeThumb.js L29–34가 nativeImage.createThumbnailFromPath IPC. edge.js는 electron-edge-js, Magick.Core.dll/Magick.dll, Office/PPT/Excel DLL 등으로 C# interop 선언 | OS thumbnail은 새 구현으로 요청 가능하지만 main handler·DLL 내부 형식별 behavior 미확인. Office fidelity는 별도 engine 필요 |
| RAW/TIFF | raw.js L94–133 raw-parser metadata/embedded thumbnail, UTIF decode, 실패 시 nativeThumb fallback1920 | 독립 RAW library/embedded thumbnail parser 필요. Camera RAW 전체 demosaic 동등성 보장 못 함 |
| HEIC | heic.js L58–83 libheif JS/WASM Worker로 decoder; canvas 변환. 플랫폼 native fallback | 독립 공개 libheif build/provider를 별도 설치·검증해야 함 |
| Font | font.js L234부터 opentype parser, 실패 Typr; L125 부근 FontFace→document.fonts→html2canvas, 언어별 샘플/metadata | 브라우저 지원 font preview는 독립 FontFace 구현 가능. OS install/uninstall/font activation은 별도 범위 |
| 3D | 3d.js L3/L10–15/L35 my_modules/model-thumbnail.getDataUrl에 filePath/type/size1080 전달, 반환 data URL을 파일로 저장 | 모델 renderer/포맷 loader 내부를 아직 조사하지 않아 format fidelity 미확인. 독립 OBJ/STL/GLTF 우선 구현 후보 |
| 영상·음성 | 기존 preview-window.js L31–35 mpv-video-player 및 ABLoop/EagleNotePlugin; videojs 별도 branch | HTML media 지원 codec부터 시작 가능. mpv frame stepping/폭넓은 codec/타임코드 주석은 별도 provider 작업 |
| plugin thumbnail | thumb.js L60 이후 executeJavaScriptInIsolatedWorld를 통한 동적 plugin module | 원본 plugin ABI/security enforcement/marketplace 동등성 미확인. 1차 앱은 정적 내장 provider만 지원 |
| jsc entrypoint | run.js는 bytenode require, --no-lazy flags, run.jsc/main.jsc 로딩. inventory에 app/js/core.jsc 9,256 bytes unpacked, main.jsc 2,480 bytes 존재 | bytecode는 미실행·미역변환. 앞서 읽은 readable bundle과 helper로 답할 수 있는 UX만 사양화 |

edge.js는 실행 시 ProgramData/Eagle/edge-cs.dll 복사, OS font/reveal/screenshots 등 부작용을 가진 init 텍스트를 포함한다. **이 코드를 require하거나 기존 Eagle DLL을 호출하지 않았다.** 모든 native 행은 호출 경로의 정적 관찰이며 DLL 성공·OS 설치 상태·decoder coverage를 증명하지 않는다. 라이선스/암호화/인증 우회는 이 조사·앱 구현 대상이 아니다.

## 완료 범위와 남은 독립 작업

| 질문 | 조사 상태 | 새 코드 구현 후보/남은 한계 |
|---|---|---|
| 폴더 auto tags·membership 삭제·수동 순서 | 답변됨(정적) | own JSON에 subtree·autoTags·per-folder ID order; 실제 Eagle 실행 비교 없음 |
| 태그 그룹 이동/복사·rename/merge | 답변됨(정적) | 모든 참조 원자적 치환/중복 제거; starred/undo 원본 미확인 |
| smart/filter 조건 의미 | 답변됨(정적), AI/activation 부분 미해결 | field/units/date/negative groups 구현; OS/AI가 없으면 미지원 명시 |
| 일반 검색 확장 | 답변됨(정적), runtime corner case 미해결 | 독립 Boolean parser로 한글/영문부터 지원 |
| PDF/font/basic media | 경로 확인, fidelity 부분 답변 | 독립 open-source decoder/브라우저 API로 구현 가능 |
| RAW/PSD/HEIC/3D/native/Office/plugins | 경계 확인, engine 내부 미해결 | importer는 보존하고 미리보기 지원 정도를 명시; provider 없으면 graceful placeholder |
| 원본 library disk compatibility/백엔드/bytecode | 미해결 | 의도적으로 own format 유지. 사용자 library에 접근/쓰기 금지 |

이 조사 완료는 기능 복제 완료가 아니다. 원본 UI의 실제 동작과 모든 포맷/성능/플러그인 호환성을 검증하지 않았으므로 새 앱 기능마다 구현 완료·부분 지원·미지원 상태를 분리해야 한다.

## 추가 추출 출처

아래 member는 모두 위 ASAR에서 읽기 전용으로 추출해 `remaining-read/`에 저장했다. 전체 파일 해시는 `remaining-provenance.json`; bundle에서 선택한 선언·함수·할당 69개 조각은 `remaining-slice-provenance.json`에 개별 해시/줄 범위를 보존한다.

| member | bytes | SHA-256 |
|---|---:|---|
| `run.js` | 170 | `e84f463ab8be495e946432bd8e171cccdcf560cac4c0a1271ce33ada97284edf` |
| `app/main.js` | 3860 | `05e0db96a85c3a4d7801555fa6e57ed06312c955684f1a050d942aa5fa6ca750` |
| `app/app.bundle.js` | 4408963 | `ea58ae379d5852d77c6702a9c5c9562664d5f69ffddfc41316b5703772d1da6b` |
| `app/js/plugin/handlers.js` | 1033 | `11a5eb55b8d72118dc2a60256cc1644c4a02bc35cf4279b05cd991f24b78569d` |
| `app/js/background.js` | 253563 | `c9d1272c9c928321c255b8b87fe4798406e60658e5bb4e42095a12c1b8b02efb` |
| `app/js/thumbs/psd.js` | 1304 | `888c2a07fa1f711e11782abf1bdb5eceb11e71ebca9bfe0664581521c6e62afe` |
| `app/js/thumbs/ai.js` | 929 | `973979def2a48d72f585ddc17b2fe178bcbba333c87ddec707ec6b557baa1a77` |
| `app/js/thumbs/native.js` | 954 | `45ebe2fefc96157bc6c7a756a71cc1f1dd94897f16181024a4afeb02238f46e0` |
| `app/js/thumbs/raw.js` | 11108 | `c47be7ba014b8f5064a590c84978a85ee715911e19a5f4d9636a59cbef1f0868` |
| `app/js/thumbs/3d.js` | 1571 | `a25b0e2acc8a428571ec7d6cba11db2bcb6e85c9ec3bd037c9ba553b7c0c3b8d` |
| `app/js/thumbs/font.js` | 24262 | `a45837ae3588a951c8df8e41bac8bb94eaf804f552ab9d509a791ea2d3a342b5` |
| `app/js/thumbs/heic.js` | 5717 | `b698249ead14315c8f6c7737cb26da779f52baf77d55cc3de5e20b29db739742` |
| `app/js/thumbs/pdf.js` | 4660 | `4f30bc038dc1bf84922c3541d56a3ac80e046bbff4de6ecc86c7496eb718f74a` |
| `app/js/thumbs/thumb.js` | 8840 | `52bc0f2db074958633f876c298166303dd69a9660b6d4a2d5ba01ca878dd3de5` |
| `app/js/directives/tag-manager.html` | 9454 | `c6a73b8281a2cc35f20051396f22cc4532678f164ad84791d036c58ae3867173` |
| `app/js/utils/magick.js` | 642 | `1c309688bf4f1b6bc4ecda4857dfd60ae6608c2adc4f6b2e9bfec3360e10bf03` |
| `app/js/utils/nativeThumb.js` | 1661 | `0e6b1663b690e0e249aa8abab540271c6e1d0687288018369ae2fb1344892359` |
| `app/js/utils/edge.js` | 27284 | `dcbbcb5439f64b9cfe5a39e1ba65754428a5f229c92f53a4a5233dcb4cea27e2` |

근거 파일 자체의 SHA-256: `remaining-provenance.json` = `4aa0ead1a7572f6a4efe8e0b4d53acb769d868768d57c72890ef6f5935ff03ec`; `remaining-slice-provenance.json` = `51fb9bf9524a47e3c169a53ce51b7ce878ea71831676a0e97f711093e7e1a6e5`. 원본 줄을 직접 읽은 AutoTaggingController/merge/drag handler는 bundle SHA와 위 줄 위치를 기준으로 재확인한다. 추가 REA 입력에는 그 전체 handler를 넣지 않았으므로 snippet graph가 이 외부 경로를 포함한다고 주장하지 않는다.
