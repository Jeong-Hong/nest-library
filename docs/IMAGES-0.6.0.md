# 전문 이미지 지원 0.6.0

검증일: 2026-10-12 (Asia/Seoul). 고해상도 → PSD/HEIC → RAW → AI/EPS → Sketch → FIG 검토 순서로 진행했습니다. 3D 뷰어·로더와 모델 미리보기 분기는 수정하지 않았습니다. 기존 Eagle과 실사용 라이브러리·개인 프로필·모델 설정은 검증에 사용하지 않았습니다.

## 지원 범위

| 대상 | 구현 | 확인한 범위와 제한 |
|---|---|---|
| 고해상도 | 원본 크기 유지, 분석·썸네일·축소 미리보기 | 직접 만든 24/48/100MP JPEG와 복잡한 PNG. 다양한 실사진 전체의 성능 결과로 확대하지 않음 |
| PSD | 합성 이미지, 레이어 목록·이름과 개별 레이어 선택 | 생성한 8/16/32비트 RGB·8비트 CMYK. 복잡한 효과 재합성·원본 레이어 편집 미지원 |
| PSB | 합성 이미지와 저장된 픽셀 레이어 미리보기 | 작은 16비트 PSB fixture. 수백 MiB 이상 실사용 PSB는 별도 검증 |
| HEIC/HEIF | libheif 미리보기·분석 | 공식 libheif의 별도 HEIC 예제. 모든 HDR·깊이 맵·보조 이미지·시퀀스는 미검증 |
| 카메라 RAW | LibRaw로 sRGB 디코딩, 가능한 EXIF 추출 | 합성 DNG 검증. ARW/CR2/CR3/NEF/NRW/ORF/RAF/RW2/PEF/SRW/SR2/SRF/MOS/KDC/DCR 연결 확인. 실카메라별 압축·파일은 별도 검증 |
| AI/EPS | PDF/PostScript 내용의 첫 페이지 렌더링 | 직접 만든 PDF 호환 AI·EPS. Illustrator 전용 데이터·모든 폰트/효과/아트보드 재현 미보장 |
| Sketch | 저장된 마지막 편집 페이지 미리보기·페이지/아트보드 목록 | 공식 구조의 자체 ZIP fixture. 다른 페이지의 새 렌더링 미지원 |
| FIG | 미지원 안내·PNG/SVG/PDF 내보내기 경로 | 완전 로컬 렌더러 미구현. 공식 온라인 API는 인증·파일 접근이 필요해 이번에 연결하지 않음 |

원본을 덮어쓰지 않고 앱 전용 PNG를 생성합니다. 고비트·CMYK 원본을 보존하고 화면용 이미지를 8비트 sRGB로 변환합니다. 인쇄 색상 일치·HDR 톤 재현은 검증하지 않았습니다. RAW의 색·밝기는 카메라 JPEG나 다른 현상 프로그램과 다를 수 있습니다.

## 사용

1. 기존 앱을 종료하고 start-packaged.cmd 또는 desktop-v0.6.0/NestLibrary.exe를 실행합니다.
2. 파일을 가져옵니다. 썸네일·색상·크기·유사 이미지 분석은 기존 백그라운드 작업자가 처리합니다.
3. 더블클릭/Space로 열고 **이미지 정보 · 레이어 / 문서**를 펼칩니다. 비트 깊이·색 공간·변환 방식·제한을 확인합니다.
4. PSD/PSB는 레이어를 선택해 개별 픽셀을 봅니다. 개별 레이어에서는 합성 이미지의 주석 편집을 막고, 합성 이미지로 돌아오면 다시 사용할 수 있습니다. 미저장 주석은 기존 저장/취소 안내를 따릅니다.
5. JPEG/PNG/WebP/AVIF/BMP/ICO의 **원본 해상도로 보기**와 축소 미리보기를 전환할 수 있습니다. **이미지 다시 분석**도 제공합니다.
6. Sketch는 저장된 미리보기와 문서 목록을 표시합니다. FIG는 Figma에서 PNG/SVG/PDF로 내보낸 자료를 가져옵니다.

변환 자료는 기존 유사 검색·Gemma 4 E4B 태깅·EmbeddingGemma 2 색인 입력에도 연결합니다. 이번에 실제 변환 PNG가 전달되는 경로는 모의 비전/임베딩 모델로 확인했습니다. 실제 모델 추론은 새로 부하 검증하지 않았습니다.

## 크기·데이터

- 이미지 처리: 512MiB·150MP·한 변 30,000px 이하. 가져오기 자체의 기존 파일 크기 제한과 별개입니다.
- 미리보기: 최대 4096px·PNG32MiB. 출력 초과 시 2048px로 축소합니다. 벡터 첫 페이지 최대 2048px, AI 입력 최대 1024px·8MiB, 썸네일 최대 640px입니다.
- 변환기: 작업당 45초. ImageMagick 메모리256MiB·맵256MiB·디스크2GiB·스레드1·40초 정책입니다. 앱 전체 RSS를 이 숫자로 제한하는 기능은 아닙니다.
- data/cache/image-previews: 최대 2,000개·2GiB, 메모리32MiB. 파일 내용/확장자·레이어 기준으로 재사용합니다. 영구 삭제와 삭제 복구에서 정리하며 이전 0.5.0 썸네일 키도 제거합니다.
- 라이브러리의 .image-work 아래 전용 임시 폴더는 정상 완료/실패 후 정리합니다. 기존 파일/DB 구조를 유지하고 JSON 메타데이터에 imageInfo를 추가합니다.
- 레이어는 합성 포함 최대256개. Sketch ZIP 항목4,096개, 미리보기20MiB, JSON당4MiB, 페이지100개·페이지별 상위 아트보드256개 범위입니다. ZIP64·분할 ZIP은 미지원입니다.

## 변환기와 재현

runtime/image-tools에 격리하고 패키지에는 전용 사본을 넣습니다. 설치 프로그램·레지스트리·전역 PATH·기존 프로그램·모델 환경을 변경하지 않습니다. 공식 URL과 SHA-256을 고정해 확인합니다.

| 구성 | 버전 | 출처 |
|---|---|---|
| ImageMagick | 7.1.2-33 Q16-HDRI x64 | [공식 배포](https://imagemagick.org/download/), [지원 형식](https://imagemagick.org/formats/) |
| 내장 libheif / LibRaw | 1.23.6 / 0.22.2 | [libheif](https://github.com/strukturag/libheif), [LibRaw](https://www.libraw.org/docs) |
| Ghostscript | 10.08.0 | [공식 배포](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/tag/gs10080) |
| Sketch | ZIP/JSON·저장 preview | [공식 명세](https://developer.sketch.com/file-format/) |
| FIG API 검토 | 이번에 연결하지 않음 | [Figma 공식 API](https://developers.figma.com/docs/rest-api/file-endpoints/) |

로컬 패키지에 ImageMagick LICENSE/NOTICE, Ghostscript COPYING와 리소스를 포함합니다. 바이너리·fixture·프로필은 Git에 넣지 않습니다. 고정 해시는 [image-tools.lock.json](../scripts/image-tools.lock.json)에 기록합니다.

새로 복제한 Windows x64 환경:

    npm ci
    npm run setup:images
    npm run test:images:fixtures
    npm run test:images
    npm run test:images:ui
    npm run build:desktop
    node test/professional-images-ui.test.cjs --packaged

빈 테스트 프로젝트에서 설치를 처음부터 재현했습니다. HEIC 예제는 별도 폴더에만 다운로드하고 공식 commit·해시를 검증합니다. 다른 자료는 직접 생성했습니다. 이전 10만 JPEG는 재생성하지 않았습니다.

결과·3D 소스 보존 근거: [validation-0.6.0.json](verification/validation-0.6.0.json).

![0.6.0 고해상도 미리보기와 이미지 정보](images/professional-images-0.6.png)
