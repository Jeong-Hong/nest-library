# Nest 선언형 플러그인

Nest Library의 플러그인은 자체 JSON 액션 형식이다. 실행 코드, 네이티브 모듈, Eagle의 플러그인 ABI를 사용하지 않는다. Eagle 설치본의 compiled JavaScript/native 플러그인 동작과 전체 ABI는 정적 분석으로 확정하지 못했으므로, 기존 Eagle 플러그인을 설치하거나 호환된다고 표시하지 않는다. 기존 Eagle·사용자 라이브러리·확장 설정은 이 기능에서 접근하지 않는다.

## 설치와 예제

프로젝트 `plugins` 바로 아래에 플러그인별 폴더를 만들고 `plugin.json` 한 개를 둔다. 기본 경로는 `D:\Projects\EagleReplica\plugins\<폴더>\plugin.json`이다. 폴더 이름과 manifest의 `id`는 같을 필요가 없지만, 모든 manifest의 `id`는 서로 달라야 한다. 누락되거나 잘못된 manifest는 목록의 `errors`에 표시한다. 실행 전에도 다시 읽어 검증한다. `plugins` 폴더가 없으면 빈 목록을 반환하며 자동으로 만들지 않는다.

동봉된 `plugins/example/plugin.json`은 두 명령을 제공한다.

- **reference 태그 추가**: 선택한 항목의 기존 태그를 유지하고 `reference`를 추가한다. 대소문자를 구분하지 않고 중복을 합치며 기존 표기를 유지한다.
- **별점 4 이상 스마트 폴더 만들기**: 현재 라이브러리에 별점 4 이상 규칙의 스마트 폴더를 새로 만든다. 항목을 복사하거나 이동하지 않는다. 다시 실행하면 별도의 새 폴더가 생긴다.

## 데이터 형식

```json
{
  "application": "nest-library-plugin",
  "version": 1,
  "id": "my-reference",
  "name": "Reference 액션",
  "description": "선택한 항목을 reference로 분류",
  "commands": [
    {
      "id": "add-reference",
      "label": "reference 태그 추가",
      "description": "기존 태그를 유지",
      "action": "add-tags",
      "tags": ["reference"]
    },
    {
      "id": "create-rated",
      "label": "별점 4 이상 스마트 폴더",
      "action": "create-smart-folder",
      "folder": {
        "name": "별점 4 이상",
        "parentId": null,
        "rules": { "field": "rating", "op": "gte", "value": 4 }
      }
    }
  ]
}
```

최상위는 위 속성만 허용한다. `description`은 생략하면 빈 문자열이다. `application`, `version`, `id`, `name`, `commands`는 필수다. `commands`는 1–100개이며 명령마다 `id`, `label`, `action`이 필요하다. 플러그인·명령 ID는 `/^[a-z0-9-]{1,64}$/`이며 이름·label은 최대 255자, description은 최대 2,000자다. 문자열은 앞뒤 공백을 제거하고 제어문자를 거부한다.

`add-tags`는 `tags`만 추가로 받으며, 1–100개의 비어 있지 않은 태그(각 최대 128자)를 지정한다. 저장소의 항목별 전체 태그 상한은 200개다. `create-smart-folder`는 `folder`만 받으며, folder에는 `name`, `rules`, 선택적인 `parentId`만 허용한다. rules는 Nest 저장 엔진과 같은 날짜·크기·별점·색상·폴더·중첩 AND/OR/NOT 문법과 상한을 따른다. 목록에서는 문법·값을 검증하고, 실행에서는 폴더 참조와 부모 ID가 현재 라이브러리에 실제 존재하는지 검증한다. 다른 라이브러리의 ID를 적은 manifest는 그 라이브러리에서 실행할 수 없다.

`action.js`, `code`, `script`, `filePath`, URL 요청, 실행 파일·네이티브 ABI 등의 추가 속성·액션은 거부한다. JSON 태그나 이름 안의 코드처럼 보이는 문자열은 일반 metadata 문자열일 뿐 실행하지 않는다.

## 모듈 계약

```js
const { PluginManager } = require('./src/plugins.cjs');
const plugins = new PluginManager(projectRoot, () => activeLibrary);
plugins.list();
plugins.run('example', 'tag-reference', { ids: ['an-existing-item-id'] });
plugins.run('example', 'four-stars', { ids: [] });
```

`getLibrary` 콜백을 실행할 때마다 호출하므로 백업 복구 등으로 활성 라이브러리가 바뀌면 새 라이브러리를 사용한다. 목록을 읽는 데 라이브러리가 필요하지 않다.

`list()`는 다음 정보를 반환한다. 명령의 tags/rules/action data는 공개 목록에 포함하지 않는다.

```json
{
  "plugins": [{
    "id": "example",
    "name": "Nest 예제 액션",
    "description": "...",
    "commands": [{ "id": "tag-reference", "label": "reference 태그 추가", "description": "..." }]
  }],
  "errors": [{ "path": "플러그인 manifest의 절대 경로", "error": "검증 오류" }]
}
```

`run(pluginId, commandId, {ids})`는 동기적으로 실행하며 실패하면 예외를 던진다. context는 `ids`만 허용하고 생략하면 빈 배열이다. ID는 최대 1,000개이며 저장소에서 존재 여부를 확인한다. 중복 ID는 한 번 처리한다. 태그 액션에는 항목을 하나 이상 선택해야 한다. 스마트 폴더 생성에는 빈 선택을 사용할 수 있지만, ID를 전달하면 그 ID도 검증한다.

태그 결과는 `{pluginId, commandId, action: 'add-tags', updatedItemIds, changedCount}`다. 모든 항목의 ID와 합친 태그를 먼저 검증한 후 한 번의 저장소 commit으로 적용한다. 태그가 모두 이미 있으면 commit하지 않는다. 저장소의 되돌리기 기록에도 한 번의 metadata 변경으로 들어간다. 저장소 내부 `_items`, `_validatedPatch`, `_commit` 계약을 사용하므로 저장 엔진을 바꾸면 이 결합도 함께 검증해야 한다. 항목의 태그·변경 시간 외에는 수정하지 않으며, 선택한 자체 휴지통 항목도 metadata를 수정할 수 있다.

스마트 폴더 결과는 `{pluginId, commandId, action: 'create-smart-folder', folder}`다. `Library.createSmartFolder`로 검증·저장한다. 이 액션은 선택 항목의 metadata를 바꾸지 않는다. 두 액션 모두 자료의 파일 바이트나 가져오기 원본을 쓰거나 삭제하지 않는다.

## 파일 접근 경계와 제한

프로젝트·plugins 컨테이너·플러그인 폴더·manifest를 매번 확인하고 심볼릭 링크·정션·리디렉션 경로를 거부한다. `plugin.json`은 보통 파일이고 hard link 수가 1이어야 한다. 저장 엔진의 Eagle 설치·`.library` 보호 경로 검사도 적용한다. 프로젝트 디렉터리를 교체하면 생성된 manager를 다시 사용하지 못한다.

manifest는 최대 256 KiB의 UTF-8이며 고정된 크기의 버퍼로 읽고, 디렉터리·파일 identity 및 읽기 전후 수정 상태를 검사한다. plugins 컨테이너 아래에는 최대 200개 폴더를 허용한다. ID가 충돌하면 모든 충돌 후보를 실행 목록에서 제외한다. 이 검사는 일반적인 로컬 파일 변경과 링크 경계를 다루며, 같은 OS 계정이 동시에 경로를 공격적으로 바꾸는 상황에 대해 커널 수준 격리를 제공하는 것은 아니다.

플러그인에 임의 JS 실행, 네트워크, 원본 파일 쓰기, UI 주입, 미리보기 provider, 자동 규칙 트리거, AI 액션, Eagle 플러그인 변환 기능은 없다. 명령은 사용자가 선택해 실행하는 metadata 액션이다. manifest 편집 화면·플러그인 다운로드/시장·자동 업데이트는 제공하지 않는다.

## 검증

`node --test test/plugins.test.cjs`는 새 라이브러리와 `work/test-fixtures`에 만든 임시 플러그인만 사용한다. 목록의 data 비공개, 태그 union/상한·선택 검증·한 번의 저장/되돌리기, 스마트 조건/부모 참조, 활성 라이브러리 변경, 실행 시 재검증, 잘못된 UTF-8/JSON·크기·schema·중복 ID·실행 코드 속성 거부, hard link·정션·ancestor 경계, 읽기 중 변경 거부를 검사한다. 파일 심볼릭 링크 생성은 이 Windows 계정에서 권한 때문에 건너뛸 수 있으며 별도로 결과를 보고한다. 기존 Eagle 실행이나 원본 라이브러리를 사용하는 테스트는 없다.
