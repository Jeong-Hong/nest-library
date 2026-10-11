# Nest Library 브라우저 수집 확장

이 확장은 새로 작성한 Manifest V3 패키지이며 독립 Nest Library API v1과 연결한다. Eagle 확장, 기존 Eagle 설정, 브라우저 프로필을 읽거나 가져오지 않는다. Eagle 브라우저 확장/API와 호환된다는 의미가 아니다. 앱이 켜져 있고 로컬 API를 사용자가 켠 동안만 수집할 수 있다.

## 수동 설치와 연결

1. Nest Library에서 로컬 API 연결 화면을 열고 API를 켠다. 화면의 실제 주소와 연결 토큰을 복사한다. 기본 주소는 `http://127.0.0.1:41597`이며 포트가 다르면 앱에 표시된 주소를 사용한다.
2. Chrome 123 이상에서 주소창에 `chrome://extensions`를 입력한다. 개발자 모드를 켜고 **압축해제된 확장 프로그램을 로드합니다**를 선택한다.
3. `manifest.json`이 들어 있는 프로젝트의 `browser-extension` 폴더를 선택한다. 기본 프로젝트 경로는 `D:\Projects\EagleReplica\browser-extension`이다. Chrome의 일반 확장 아이콘이 생긴다. 자동 프로필 설치·레지스트리 등록·기존 확장 수정은 하지 않는다. 이 방식은 [Chrome의 로컬 확장 설치 안내](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)를 따른다.
4. 확장의 **설정**에서 앱 주소와 토큰만 입력하고 **설정 저장 → 연결 확인**을 누른다. `Bearer ` 접두사는 입력하지 않는다. 연결 확인은 입력 중인 값도 확인할 수 있으므로, 수집 전에 저장까지 마친다.
5. HTTP/HTTPS 페이지에서 확장을 열어 저장 폴더와 태그를 고르고 수집한다. 태그는 쉼표로 구분한다. 페이지의 이미지/링크를 우클릭해서도 수집할 수 있다. 우클릭 수집은 팝업에서 마지막으로 지정한 폴더·태그를 사용한다.

Edge에서는 확장 관리 화면의 개발자 모드와 **압축 풀린 확장 로드**로 같은 폴더를 선택할 수 있다. [Microsoft의 sideload 안내](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading) 참조. 개인 Chrome/Edge 프로필에 설치한 것은 아니며, 별도 임시 Edge 프로필의 실기 결과는 아래에 기록했다.

## 수집 방식과 실제 차이

| 동작 | 확장이 보내는 요청 | 로그인·페이지 상태 |
|---|---|---|
| 북마크 저장 | `mode: bookmark`, 현재 HTTP/HTTPS 주소·제목 | 주소와 제목만 저장한다. 페이지 내용을 복사하지 않는다. 앱의 현재 북마크 포맷은 텍스트 파일+URL metadata이다. |
| 현재 화면 PNG | 사용자가 연 탭의 `captureVisibleTab` → `mode: image`, PNG data URL | 현재 보이는 영역의 픽셀을 캡처한다. 브라우저에 표시된 로그인·스크롤·동적 화면이 이미지에 반영된다. 쿠키/로그인 데이터를 전달하는 것은 아니다. |
| 페이지 전체 캡처 | `mode: screenshot`, 현재 주소·제목 | 앱이 주소를 별도 세션에서 다시 연다. 사용자 Chrome/Edge의 쿠키·로그인·현재 DOM·스크롤 상태는 공유되지 않는다. 로그인 페이지, SPA 상태, lazy loading, 무한 스크롤은 원래 화면과 다를 수 있다. 앱의 캡처 provider가 필요하다. |
| 우클릭 이미지 저장 | `mode: download`, `srcUrl` | 앱이 URL을 다운로드한다. 브라우저 쿠키·referrer는 보내지 않으므로 인증/핫링크 제한 사이트는 실패하거나 다른 응답을 줄 수 있다. `blob:`/`data:` URL은 지원하지 않으며 현재 화면 PNG를 사용할 수 있다. |
| 우클릭 링크 북마크 | `mode: bookmark`, `linkUrl`, 대상 호스트를 제목으로 사용 | 링크가 가리키는 주소를 저장한다. 링크 텍스트와 대상 페이지 제목을 읽는 DOM 스크립트는 없다. |

Chrome의 [captureVisibleTab 문서](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab)는 **보이는 영역**을 캡처하는 API로 정의한다. 확장은 `activeTab`을 사용하고, 캡처 전후 활성 탭이 달라지면 이미지를 보내지 않는다. 임의 페이지 스크립트 주입, `<all_urls>`, `tabs`, `scripting`, `cookies`, `downloads`, `notifications` 권한은 요청하지 않는다.

확장 요청의 PNG는 디코딩 크기 최대 **20 MiB**, POST JSON은 UTF-8 최대 **30 MiB**이다. 북마크/다운로드/서버 캡처 주소는 credentials 없는 HTTP/HTTPS만 허용한다. 현재 화면 수집도 HTTP/HTTPS 페이지로 제한했다. 이미지 다운로드 크기와 지원 형식, 전체 캡처 provider의 추가 제한은 앱에서 다시 검사한다.

오류는 팝업에 표시하고 우클릭 결과는 확장 배지 `OK`/`!`와 팝업의 최근 수집 메시지로 확인할 수 있다. 중복이면 이미 있는 자료라고 표시하고, 가져오기 실패를 저장 성공으로 표시하지 않는다. 응답이 25초를 넘으면 요청 대기를 중단한다. 이미 앱에서 처리 중일 수 있으므로 자동 재시도 없이 앱에서 저장 결과를 확인해야 한다.

## 연결·보관 경계

확장 host permission은 `http://127.0.0.1/*` 하나다. 옵션은 정확한 `http://127.0.0.1[:port]` origin만 허용하고 HTTPS, `localhost`, IPv6, 사용자명/비밀번호, 경로, query, fragment, 외부 호스트, 다른 IP 표현을 거부한다. API fetch는 `redirect:error`, `credentials:omit`, `cache:no-store`, `referrerPolicy:no-referrer`로 실행한다.

주소와 토큰은 `chrome.storage.local.nestConnection`에 저장하고 sync로 옮기지 않는다. `setAccessLevel(TRUSTED_CONTEXTS)`로 확장 내부 접근만 허용한다. 토큰은 API의 `Authorization: Bearer <사용자 토큰>` 헤더에만 쓰며 URL/본문/페이지/로그에 넣지 않는다. 웹 페이지 content script 자체가 없다. 옵션 토큰 입력은 password 필드이고, 연결 설정 삭제는 주소·토큰·최근 결과·기본 폴더/태그를 해당 확장의 local storage에서 지운다. [Chrome Storage 접근 수준 설명](https://developer.chrome.com/docs/extensions/reference/api/storage#method-StorageArea-setAccessLevel) 참조.

팝업→worker 메시지도 같은 확장 ID의 `popup.html`에서 온 경우만 받는다. 탭 ID만 받아 Chrome의 탭 정보를 다시 확인하며 팝업이 전달한 임의 페이지 URL로 수집하지 않는다. 서버 오류에 토큰이 포함되면 화면용 메시지에서 지운다. 토큰 저장소는 브라우저가 관리하는 로컬 보관이며 암호화된 금고라는 보장은 하지 않는다.

## API 계약

모든 요청에 Bearer Authorization이 필요하다. 서버는 `chrome-extension://[a-p]{32}` Origin을 허용한다. 확장이 Origin을 임의 문자열로 설정하지 않으며, 서버와 브라우저가 처리한다. 다음은 응답 envelope 없이 직접 JSON을 반환하는 API v1 계약이다.

| 경로 | 응답/입력 | 확장 사용 |
|---|---|---|
| `GET /api/status` | `{application:"Nest Library",version:1,itemCount:number}` | 연결 확인과 수집 전 앱 identity 확인 |
| `GET /api/folders` | `{id,name,parentId,...}[]` | 팝업 폴더 선택 |
| `GET /api/items` | 앱의 페이지별 item query | 현재 확장은 호출하지 않음 |
| `POST /api/capture` | 아래 JSON → `{added:[],duplicates:[],skipped:[]}` | 실제 저장 요청 |

```json
{
  "mode": "bookmark",
  "url": "https://example.com/reference",
  "title": "Reference",
  "tags": ["참고"],
  "folderId": null
}
```

mode는 `bookmark`, `download`, `screenshot`, `image`이다. `image`는 추가로 `imageData: "data:image/png;base64,..."`를 보낸다. popup은 URL/제목을 현재 탭에서 읽고 `visible` UI 동작을 worker에서 `image` API 요청으로 바꾼다. 확장 폴더 선택은 실제 서버의 폴더 ID를 사용한다. API 토큰을 바꾸면 확장 설정에도 새 토큰을 저장해야 한다.

## 검증과 남은 사항

`node --test test/browser-extension.test.cjs`로 정적 JS 문법, manifest 권한, 옵션의 주소/토큰 검증, Bearer 요청, API identity 확인, image/body 제한, HTTP 오류/중복/실패 안내, popup/options DOM 처리, 현재 탭 PNG와 서버 캡처 분기, context menu 라우팅, 외부 메시지 거부, 탭 변경 중단을 검증한다. mock chrome/fetch만 사용해 실제 브라우저 프로필·웹 페이지·사용자 라이브러리에 접근하지 않는다.

2026-10-11 설치된 **Edge 155.0.4283.45**를 새 `work/test-fixtures/extension-live-*/browser-profile`에서 headless로 실행해 다음을 실제 확인했다. 테스트는 자체 HTTP 화면·새 Library·CaptureService·LocalAPI만 사용했고 개인 프로필·클립보드·Eagle·기존 자료를 읽거나 바꾸지 않았다. 임시 브라우저와 서버를 종료하고 프로필·테스트 라이브러리를 삭제했다.

- `--load-extension`/`--disable-extensions-except`로 MV3 worker 로드
- 확장 자체 local storage의 테스트 토큰과 Bearer API 상태 조회
- 실제 worker 북마크 요청 → 인증된 LocalAPI → 새 Library의 제목·URL·TXT 저장
- 실제 browser POST의 `chrome-extension://<id>` Origin과 일치하는 CORS 응답, 별도 OPTIONS preflight

현재 화면 PNG의 실기 검증은 **막힘**으로 기록했다. headless에서 `chrome.action.openPopup()` API를 호출해도 toolbar 사용자 클릭의 `activeTab` grant가 생기지 않았고, 실제 `captureVisibleTab`은 `Either the '<all_urls>' or 'activeTab' permission is required` 오류를 반환했다. 권한을 확대하거나 개인 프로필을 변경하지 않았다. [Chrome activeTab 문서](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)의 사용자 동작으로 확장을 실행하는 방식에 따라, 실제 툴바 클릭 후 PNG 저장은 수동 확인이 필요하다. 이 오류를 저장 성공으로 표시하지 않는다.

선택적 실기 스크립트는 `node test/browser-extension-live.test.cjs`이며 `NEST_LIVE_PROJECT`로 이 프로젝트 경로를 지정할 수 있다. 이 PC 검증은 `D:\Projects\EagleReplica`를 지정했다. 결과는 `work/verification/browser-extension-live-results.json`에 남고, `status: blocked`와 통과한 개별 검증을 함께 기록한다. 최초 worker 로드가 실패하면 8초 내 막힘을 보고하며 브라우저 정책 우회·다운로드·개인 프로필 변경을 시도하지 않는다. 전체 수행은 28초 제한이다.

실제 사용자 클릭으로 열린 팝업·우클릭 메뉴·Chrome 실행·서비스 worker 장시간 생명주기·현재 화면 PNG·브라우저 전체 페이지 캡처 연동은 추가 확인이 필요하다. 설치 패키지는 수동 로드 준비 상태이며 Chrome Web Store/Edge Add-ons에 게시하지 않았다. [Playwright 공식 확장 테스트 안내](https://playwright.dev/docs/chrome-extensions)는 일부 branded Chrome/Edge의 확장 로드 플래그 제한을 설명하므로, 이 Edge 버전의 성공을 다른 설치본에도 적용한다고 가정하지 않는다.
