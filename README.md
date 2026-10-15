# Nest Library 0.8.0

[버전별 변경 이력](CHANGELOG.md)

Eagle의 기능과 사용 흐름을 정적 분석하고 독립 코드로 재구현한 개인용 로컬 자료 관리 앱입니다. 위치는 D:\Projects\EagleReplica입니다. 원본 Eagle 실행 코드·아이콘·로고·네이티브 DLL을 앱에 포함하지 않았습니다.

## 실행

Windows는 start-packaged.cmd를 더블클릭합니다. desktop-v0.8.0\NestLibrary.exe를 직접 실행해도 됩니다. 전체 프로젝트 폴더 구조를 유지해 주세요. 전용 실행 파일은 Node/PATH를 바꾸지 않고 실행되며 기존 start.cmd도 소스 실행용으로 사용할 수 있습니다. 두 실행 방식은 같은 독립 data 폴더를 사용합니다.

Apple Silicon Mac용 공유 파일은 `NestLibrary-0.8.0-mac-arm64.zip`입니다. Mac에서 압축을 풀고 `Nest Library.app`을 응용 프로그램 폴더로 복사합니다. `npm run build:mac` 또는 저장소의 Apple Silicon Mac build에서 재생성할 수 있습니다. macOS14 이상 대상이며 `.app`은 자료를 `~/Library/Application Support/Nest Library/data`에 저장합니다. 개인 배포본은 Developer ID 서명·공증을 하지 않아 최초 실행 승인이 필요할 수 있습니다. [Mac 배포·AI 선택 설치·검증 범위](docs/AI-SETUP-0.8.0.md)를 확인하세요.

첫 라이브러리에는 직접 만든 샘플 12개가 들어 있습니다. 파일/폴더 가져오기는 원본을 보존하고 복사합니다. Eagle 설치 경로, .library 경로, 링크 경유 입력은 제외합니다. 기존 Eagle 라이브러리를 자동으로 찾아 읽거나 수정하지 않습니다.

## 사용할 수 있는 기능

폴더 계층·수동 정렬·다중 폴더, 태그 그룹·병합·자동 태그, 메타데이터와 별점, 복합 검색과 스마트 조건, 격자/워터폴/목록·테마, 이미지/동영상/오디오/PDF/텍스트/PSD 합성/폰트/OBJ·STL·GLB 미리보기, 이미지 주석, 실행 취소·다시 실행, 휴지통/복원/영구 삭제, 드래그 복수 선택, 웹·클립보드 수집과 저장 대기열, 동일 파일 제외와 유사 이미지 검토, 백업과 별도 새 라이브러리 복구, 메타데이터 내보내기, 로컬 API와 Nest 선언형 플러그인.

Ctrl+F 검색, Ctrl+I 또는 Ctrl+O 파일 가져오기, 라이브러리에서 Ctrl+V 또는 Ctrl+Shift+V 클립보드, Ctrl+A 전체 선택, Ctrl+Z/Ctrl+Shift+Z 메타데이터 실행 취소/다시 실행, Space 큰 미리보기, 방향키 이동, Delete 휴지통, Alt 네이티브 메뉴입니다. 입력란에서는 일반 텍스트 편집을 유지합니다. 주석은 저장 버튼을 눌러 반영하며 이미지 파일은 변경하지 않습니다.

카드 또는 빈 공간에서 드래그해 복수 선택합니다. Ctrl/Cmd+드래그는 선택을 토글하고 Shift+드래그는 합칩니다. Esc는 이전 선택으로 되돌립니다. 격자·워터폴·목록에서 가장자리 자동 스크롤을 지원하며 현재 페이지 200개 범위입니다.

브라우저 확장은 browser-extension 폴더를 Chrome/Edge에서 수동으로 로드합니다. 앱의 브라우저·API 연동 창에서 시작한 뒤 주소와 토큰을 확장 옵션에 입력합니다. API는 127.0.0.1에서만 연결받습니다. 토큰을 일반 문서에 저장하지 마세요. 확장 0.2.0은 북마크·현재 화면·로그인된 탭 전체·영역 캡처·이미지 복수 수집을 지원합니다. 앱과 팝업의 수집 대기열에서 저장·실패·재시도·취소와 이미지 분석을 확인합니다. 업데이트 후 앱을 다시 실행하고 확장을 새로고침하세요. [설치와 제한](docs/BROWSER-EXTENSION.md), [0.5.0 검증](docs/BROWSER-COLLECTOR-0.5.0.md)을 확인하세요. plugins/example에는 직접 실행할 수 있는 태그 추가·스마트 폴더 예제가 있고 docs/PLUGINS.md에 스키마가 있습니다.

## 전문 이미지

고해상도 분석·축소 미리보기·원본 해상도 전환, PSD 16/32비트·CMYK와 PSB, 레이어 선택, HEIC·RAW·AI/EPS·Sketch 미리보기를 추가했습니다. 미리보기에서 **이미지 정보 · 레이어 / 문서**를 펼칩니다. 파일512MiB·150MP·한 변30,000px, 미리보기 최대4096px 범위이며 FIG 완전 렌더링·복잡한 PSD 효과 재합성은 미지원입니다. 포터블 변환기를 포함하고 3D는 그대로 유지합니다. [지원·사용법·검증](docs/IMAGES-0.6.0.md)을 확인하세요.

## 화면 디자인

0.7.0은 다크·라이트 공통 색상과 글자 대비, 파일 카드, 검색 도구, 정보 패널, 버튼과 포커스 표시를 정돈했습니다. 왼쪽 **AI 검색 · 태깅**은 아이콘·설명이 있는 전용 버튼이며, 폴더와 태그를 스크롤해도 상단에 유지됩니다. AI 창은 검색을 먼저 보여주고 색인·태깅·유사 이미지 작업을 설명과 함께 구분합니다. 작은 창에서는 검색 도구를 두 줄로 배치합니다. 기존 테마·보기·선택 설정은 유지됩니다. [변경 및 검증 범위](docs/UI-0.7.0.md)를 확인하세요.

## 로컬 AI 검색과 태깅

0.8.0은 **AI 검색 · 태깅 → AI 모델 설치 → AI 두 모델 설치**에서 Ollama·E4B·EmbeddingGemma 2와 필요한 실행 환경을 준비합니다. 선택 설치이며 다운로드 진행·중지·이어받기와 자동 연결 설정을 지원합니다. Apple Silicon용 신규 임베딩 설치는 CPU FP32로 동작합니다. 여유 공간25GB 이상을 요구하며30GB 이상·메모리16GB 이상을 권장합니다. 기존에 설정된 실행 환경과 모델이 있으면 재사용합니다. [설치 안내](docs/AI-SETUP-0.8.0.md).

왼쪽 AI 검색 · 태깅 버튼을 누르고 색인을 만든 뒤 문장 또는 이미지로 검색합니다. 선택 이미지 태깅은 기존 태그를 보존하면서 새 태그를 추가합니다. 모델 설정에서 새 자료 자동 태깅·색인을 켤 수 있으며 기본값은 수동입니다. 설정 저장 버튼 옆에 미저장·저장 중·저장 완료 또는 오류를 표시합니다. 기존 Ollama gemma4:e4b와 로컬 EmbeddingGemma 2 실행환경을 재사용합니다. 연결 경로와 지원 범위는 docs/AI.md를 확인하세요.

## 저장 및 복구

data/library: 자체 파일 복사본과 SQLite 메타데이터. 이전 JSON은 전환 후 보존본. data/profile: 자체 프로필. data/cache: 용량 제한 썸네일 캐시. data/backups: 검증 백업. data/restored-libraries: 복구한 별도 라이브러리. data/exports: 내보낸 메타데이터. data/ai: 로컬 AI 설정과 벡터 색인. data/capture-queue.sqlite: 독립 수집 요청·결과. 복구 후 선택은 data/library-location.json에 유지합니다. 원래 라이브러리는 보존합니다.

일반 삭제는 휴지통 이동이며 사진·태그·벡터를 보존해 복원할 수 있습니다. 휴지통의 **선택 항목 영구 삭제** 또는 **휴지통 비우기**는 확인 후 현재 라이브러리의 파일 복사본·메타데이터·해당 자료의 이미지/텍스트 벡터를 제거합니다. 휴지통에서 Delete 키와 우클릭 메뉴로도 사용할 수 있습니다. 영구 삭제는 실행 취소할 수 없으며 세션의 실행 취소 기록을 비웁니다. 가져오기 전 원본, 기존 백업·내보내기·이전 JSON 보존본은 그대로 유지합니다. 삭제 도중 파일 잠금이나 앱 종료가 발생하면 삭제 기록을 유지하고 재시도/다음 실행에서 정리를 이어갑니다. AI·대량 편집 중에는 완료 후 삭제해야 합니다. 디스크 용량 축소나 저장매체의 복구 불가능한 덮어쓰기를 보장하는 기능은 아닙니다.

실행 파일은 src/ui의 배포 사본, Electron 44.7.0 및 고정 의존성을 포함합니다. data의 자료는 실행 패키지에 복사하지 않습니다. runtime/node-v24.21.0-win-x64는 개발용이며 전역 설치를 사용하지 않습니다. 작업/검증 자료는 work, 소스·분석·문서는 프로젝트 안에 있습니다.

## 검증과 제한

0.8.0은 Windows 단위186개 중185개·링크 권한1개 제외, 기본 UI11개·AI UI7개·설치 UI8개·패키지 설치 UI8개·패키지 디자인13개를 통과했습니다. 실제 Apple Silicon에서 단위48개, 새 Python/패키지와 EmbeddingGemma 다운로드·CPU FP32 텍스트/이미지·Ollama 실행5개, 완성 앱 설치 UI8개를 통과하고 공유용 ZIP을 생성했습니다. E4B 전체 가중치의 새 다운로드와 Mac 실제 태깅 추론은 이번 검사에 포함하지 않았습니다. [0.8.0 결과](docs/verification/validation-0.8.0.json), [Mac CI](https://github.com/Jeong-Hong/nest-library/actions/runs/38746525270).

0.7.0은 단위156개 중155개, 실제 앱 UI83개(화면 디자인13개·10,000건 가상 화면 포함), 패키지 화면 디자인13개를 통과했습니다. Windows 링크 fixture1개는 권한으로 건너뛰었습니다. 다크·라이트와 최소 창 크기, 세 가지 보기, AI 버튼·키보드 접근·글자 대비를 확인했습니다. 숨겨진 테스트 창의 캡처 시간 초과2건은 캡처 방식을 수정한 뒤 재검증했습니다. [0.7.0 결과](docs/verification/validation-0.7.0.json)와 [화면 검증 범위](docs/UI-0.7.0.md)를 확인하세요.

0.6.0은 단위 156개 중 155개, 앱 UI 70개(10,000건 가상 화면 포함), 전문 이미지 변환·연결 19개와 패키지 이미지 UI 7개를 통과했습니다. Windows 링크 생성 fixture 1개는 권한으로 건너뛰었습니다. 새 설치 재현과 3D 소스/분기 보존도 확인했습니다. [결과](docs/verification/validation-0.6.0.json)와 [지원 제한](docs/IMAGES-0.6.0.md)에 기록했습니다.

이전 0.5.0은 단위 150개 중 149개, 실제 앱 UI 63개(10,000건 가상 화면 포함), Chrome/Edge 수집 16개, 패키지 선택·대기열/영구 삭제 14개 검증을 통과했습니다. Windows 링크 fixture 1개는 생성 권한으로 건너뛰었습니다. [0.5.0 결과](docs/verification/validation-0.5.0.json)와 [수집·선택 사용법](docs/BROWSER-COLLECTOR-0.5.0.md)에 범위를 기록했습니다.

이전 0.4.0은 SQLite 저장소, DB 페이지 조회, 화면 가상화와 백그라운드 분석을 적용했습니다. 단위 검사 134개 중 133개와 실제 UI 49개, 10만 JPEG 부하 검증 및 실행 패키지가 통과했습니다. Windows 링크 fixture 1개는 권한으로 건너뛰었습니다. 범위·실측·전환 방식은 docs/PERFORMANCE-0.4.0.md에 기록했습니다. 기능별 차이는 docs/features.md, 이전 검증은 docs/VALIDATION.md·AI-VALIDATION.md·FIXES-0.3.1.md를 확인하세요. Eagle 전체와 완전히 같은 앱이라는 보장은 하지 않습니다.

FIG 완전 로컬 렌더링, 복잡한 PSD 효과 재합성, 모든 RAW 카메라·압축 방식, Sketch 다른 페이지의 새 렌더링은 미지원 또는 추가 검증 범위입니다. Blend/FBX·Office와 Eagle 플러그인/라이브러리 형식 호환도 미지원입니다. 로컬 AI 검색·태깅은 Gemma 4 E4B와 EmbeddingGemma 2를 사용합니다. 영상 코덱과 대형 PSD/3D는 지원 범위에 제한이 있습니다. 24개 장면을 반복한 10만 JPEG 파일까지 별도 검증했으며, 서로 다른 사진 10만 장은 미검증입니다. 0.6.0에서 별도로 만든 24/48/100MP JPEG와 복잡한 PNG를 확인했으며 대형 실사진 전체의 검증 결과는 아닙니다. 10만 건의 영구 삭제 부하는 별도로 검증하지 않았습니다. 브라우저 전체 캡처는 높이 12,000px·20MP·30화면·PNG20MiB, 이미지 후보는 200개입니다. 이미지 모으기의 PNG 변환은 원본 인코딩·EXIF·애니메이션을 보존하지 않습니다.

개발 검증: dev.cmd run test:unit, dev.cmd run test:ui, dev.cmd run test:media. 전체 순차 검증은 dev.cmd run test:all, 실행 패키지 재생성은 dev.cmd run build:desktop 입니다. 결과는 work/verification에 기록합니다. 분석 근거는 docs/analysis.md·remaining-analysis.md 및 analysis/evidence에 보존했습니다.

## GitHub에서 복제한 뒤 실행

이 저장소에는 직접 작성한 소스·문서·테스트·샘플·브라우저 확장·Nest 플러그인·고정 의존성 목록을 포함합니다. 라이브러리/프로필/토큰, 의존성 다운로드, 개발 런타임, 빌드된 실행 파일과 원본 분석 추출물은 Git에 포함하지 않습니다.

Windows에서 Node.js 24 이상을 준비한 뒤 복제한 프로젝트 폴더에서 실행합니다. npm ci가 잠금 파일대로 의존성과 Electron을 설치합니다.

```powershell
npm ci
npm run setup:images
npm start
```

실행 파일 생성: npm run build:desktop. 전체 검증: npm run test:all. 실제 JPEG 10만 개 별도 부하 검증: npm run test:scale. 저장 계층 검증: npm run test:unit. PC 전용 dev.cmd는 기존 runtime이 있을 때 사용할 수 있습니다. 선택적 브라우저 실기 검사에는 설치된 Edge 또는 Chrome이 필요합니다.

원본 Eagle은 실행에 필요하지 않습니다. 재생성 가능한 검증 요약은 docs/verification, 실제 화면은 docs/images/overview.png에 보관했습니다.

![Nest Library 화면](docs/images/overview.png)

