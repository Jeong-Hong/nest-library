# AI 선택 설치와 Apple Silicon 배포 — 0.8.0

날짜: 2026-10-15 (Asia/Seoul)

## 지인이 사용하는 순서

1. `NestLibrary-0.8.0-mac-arm64.zip`을 Mac에서 풀고 폴더 안의 `Nest Library.app`을 응용 프로그램 폴더에 복사하고 실행합니다. ZIP을 그대로 전달하며 Windows에서 `.app`을 풀어 다시 압축하지 않습니다.
2. 왼쪽 **AI 검색 · 태깅 → AI 모델 설치 · 선택 기능 → AI 두 모델 설치**를 누릅니다.
3. 다운로드·설치·실행 확인이 끝나면 **전체 색인 만들기**를 실행하고 문장 또는 이미지로 검색합니다.

기본 파일 관리에는 AI 설치가 필요하지 않습니다. 설치 버튼을 누르기 전에는 모델이나 실행 환경을 내려받지 않습니다. 설치 창을 닫아도 진행하며, **설치 중지**로 멈출 수 있습니다. 앱이 종료되거나 다운로드가 실패하면 다음에 **다시 설치 · 이어받기**를 누릅니다. 검증한 파일을 재사용하고 중간 파일은 HTTP Range가 지원되는 경우 이어받습니다. 설정은 마지막 임베딩 실행 확인까지 성공한 뒤 저장합니다.

## 지원과 저장 위치

- Apple Silicon(M 시리즈), macOS 14 이상. Windows x64도 선택 설치를 지원합니다. Intel Mac 원클릭 설치는 포함하지 않습니다.
- 설치 시작 시 여유 공간 25GB 이상을 요구하고 30GB 이상을 권장합니다. 메모리 16GB 이상을 권장하며 8GB에서는 E4B 실행이 어려울 수 있습니다. 이는 배포 정책과 권장 범위이며 모든 PC에서의 추론 성능을 보장하는 수치는 아닙니다.
- Mac 앱의 자료·설정·모델은 `~/Library/Application Support/Nest Library/data` 아래에 보관합니다. 앱 번들 안에 사용자 자료를 쓰지 않으므로 `.app`을 교체해도 유지됩니다.
- Windows와 소스 실행의 기존 프로젝트 `data` 위치는 유지합니다. 기존 자료·AI 색인·설정을 자동 이동하거나 삭제하지 않습니다.
- 앱이 설치하는 AI 환경은 `data/ai/setup` 아래에 격리합니다. 전역 PATH, Python 등록, 드라이버와 시스템 Ollama 설치를 변경하지 않습니다.
- 이미 실행 중인 설정된 Ollama에 E4B 비전 모델이 있으면 재사용합니다. 없으면 앱 전용 Ollama와 별도 모델 저장소를 준비합니다. 기존 Python·EmbeddingGemma 경로에 모델 파일이 있으면 읽기 전용으로 재사용하고 실행을 확인합니다.

## 실제 설치 구성

공식 uv 0.13.1과 관리형 Python 3.12.14, 고정한 Python 패키지, Ollama 0.40.4, `gemma4:e4b`, EmbeddingGemma 2를 준비합니다. EmbeddingGemma는 검증한 revision `914f7f89142e33e77833254d9c9b90c3cef7303b`의 파일 크기·해시를 확인합니다. uv·Ollama 배포 파일도 SHA-256을 확인한 뒤 실행합니다. [설치 목록](../src/ai-install.lock.json), [패키지 버전](../src/ai-requirements.txt)을 참조하세요.

임베딩은 기존 지원 GPU에서 CUDA BF16을 유지하고, CPU 환경에서는 FP32로 실행합니다. Apple Silicon용 신규 설치는 CPU FP32 경로를 사용합니다. FP16은 사용하지 않습니다. Ollama는 Apple Silicon의 CPU/GPU를 지원하며, 임베딩 모델의 공식 안내는 BF16 또는 FP32 실행을 명시합니다. [Ollama macOS 안내](https://docs.ollama.com/macos), [EmbeddingGemma 2 모델 카드](https://huggingface.co/google/embeddinggemma-2), [uv Python 관리](https://docs.astral.sh/uv/guides/install-python/).

## Mac 앱 만들기와 전달

Apple Silicon Mac에서 `npm ci` 후 `npm run build:mac`을 실행합니다. 빌드 명령이 Electron 바이너리도 준비합니다. `.github/workflows/mac-apple-silicon.yml`도 동일하게 Apple Silicon 러너에서 단위 검사, 격리된 Python·모델 실행 검사, `.app` 생성과 패키지 UI 검사를 수행한 뒤 ZIP을 보관합니다. Windows 실행 파일은 Mac에서 사용할 수 없습니다.

0.8.0은 코드 `1f8452eb85be12f67fc9ed740b6455817f257baf`로 [Apple Silicon CI를 통과](https://github.com/Jeong-Hong/nest-library/actions/runs/38746525270)했습니다. 단위48개, 실제 새 실행 환경·EmbeddingGemma 텍스트/이미지·Ollama 실행5개, 완성 앱 설치 UI8개가 통과했습니다. 코드 서명 검증과 arm64 확인 후 ZIP을 생성했습니다. ZIP 크기는154,583,040바이트이며 SHA-256은 `01329893278d78334b5e9c3265fe901767e594bb400021a310a225212ba6967c`입니다. 다운로드한 ZIP의 체크섬과54개 src/ui 파일 내용(Windows CRLF와 Mac LF 차이 제외), 실행 파일 해시를 다시 대조했습니다. GitHub Actions 보관 파일은14일 후 만료되므로 내려받은 ZIP을 전달·보관합니다.

이 개인 배포본의 `.app`은 ad-hoc 서명을 적용하며 Apple Developer ID 서명·공증은 하지 않습니다. 지인은 출처를 확인한 뒤 macOS 보안 설정에서 최초 실행을 허용해야 할 수 있습니다. 보안 기능을 전역으로 끄는 스크립트는 포함하지 않습니다. 정식 서명·공증에는 별도의 Apple 개발자 인증서와 계정 설정이 필요합니다. [Electron 배포 안내](https://www.electronjs.org/docs/latest/tutorial/tutorial-packaging).

Git에는 소스·설치 목록·검증 요약만 보관합니다. 사용자 자료·프로필·모델 가중치·다운로드한 런타임·완성 앱은 포함하지 않습니다. Windows 전용 전문 이미지 변환기는 Mac 패키지에서 제외하므로 해당 형식의 변환 지원은 추가 범위입니다.

## 검증의 범위

단위 검사는 자체 작은 다운로드 응답으로 이어받기·해시·취소·오류·기존 설정 보존·저장 경로 격리를 확인합니다. UI 검사는 자체 라이브러리와 모의 설치 상태를 사용합니다. 네이티브 실행 검사는 별도 폴더에서 공식 uv 실행과 실제 CPU 텍스트·이미지 임베딩을 확인하며, `--full-runtime`은 Python·모델 다운로드와 앱 전용 Ollama 기동도 확인합니다. E4B 가중치의 신규 전체 다운로드와 실제 태깅 추론은 이 네이티브 검사에 포함하지 않습니다. 다운로드 API의 진행·오류·비전 지원 판정은 단위 검사에 포함합니다.

실제 실행 여부·통과 수·제한은 [0.8.0 검증 요약](verification/validation-0.8.0.json)에 기록합니다. 기존 Eagle·실사용 라이브러리·개인 프로필은 검증에 사용하지 않습니다.
