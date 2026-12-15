# 개인 웹툰 회차 발행

`E:\RPG게임 일러스트 모음집`에서 PowerShell을 연다. 로컬 Python 3.10 이상과 Pillow를 사용한다. 네트워크, 앱 실행, 별도 이미지 가공은 필요 없다.

## 실행 순서

```powershell
python -X utf8 Webtoon/source/publish.py --all --check
python -X utf8 Webtoon/source/publish.py --all --catalog
```

첫 명령은 원고·경로·이미지와 중복을 검사하고 내용 SHA-256을 출력한다. 파일은 쓰지 않는다. 두 번째 명령은 완성한 회차별로 ZIP을 만들고 검사한 뒤 모든 대상에 오류가 없으면 카탈로그에 반영한다. 실제 압축 용량, CRC와 ZIP 항목 해시는 발행 시 검사한다.

| 사용 목적 | 프로젝트 루트에서 실행할 명령 |
|---|---|
| ZIP만 발행하거나 복구 | `python -X utf8 Webtoon/source/publish.py ep01` |
| 두 회차만 갱신하고 앱에 반영 | `python -X utf8 Webtoon/source/publish.py ep01 ep02 --catalog` |
| 모든 회차의 ZIP만 갱신 | `python -X utf8 Webtoon/source/publish.py --all` |
| 도구 자체 검사 | `python -X utf8 Webtoon/source/check_publish.py` |

`--catalog`를 지정해야 기존 `Webtoon/www/catalog.json`을 쓸 수 있다. 회차 ID로 병합하고 번호 오름차순으로 정렬한다. 갱신 대상 밖의 기존 회차, characters와 작품 정보, 추가 필드는 보존한다. 카탈로그를 읽은 뒤 다른 작업이 변경했다면 덮어쓰기를 중지한다. 종료 코드 0은 처리 성공 또는 대상 없음, 1은 오류, 2는 명령 형식 오류다.

## 원고 위치와 형식

- 원고는 `Webtoon/www/series/ep01/episode.json`처럼 회차 폴더에 둔다. 폴더명과 회차 ID가 같아야 한다. ID는 첫 글자가 영문자 또는 숫자이며 이후 영문자, 숫자, 밑줄, 하이픈을 쓸 수 있다. 최대 64자다. 감상 기록을 위해 회차와 컷의 ID를 유지한다. 기존 컷의 순서가 바뀌면 북마크도 확인한다.
- UTF-8 JSON 최상위에 회차 객체 하나를 둔다. 필수 항목은 `id, no, title, hero, cast, summary, date, thumb, region, panels`다. 날짜는 실제 날짜를 YYYY-MM-DD로 쓴다. 인물 ID는 카탈로그의 12자리 16진수 문자열을 그대로 사용한다. cast는 중복 없는 배열이다.
- 컷에는 `id, src, w, h, cast, location, technique, lines, gap`을 둔다. 기법이 없으면 빈 문자열, 대사가 없으면 빈 배열을 쓴다. gap은 400px 화면 기준 0~10000이다. 가로세로 비율은 자유다. w와 h는 시트 전체의 픽셀 크기다. 생략한 값은 배포 데이터에만 보충하고, 원본과 다른 값은 오류로 처리한다.
- 시트를 나누면 `crop`에 왼쪽 위 기준 정수 `[x, y, 폭, 높이]`를 넣는다. 범위를 벗어나거나 폭·높이가 0이면 발행을 막는다. 여러 컷에서 같은 시트를 참조할 수 있다. 미사용 면적과 겹친 면적은 합집합으로 계산한다. 여백과 겹침, 50~70컷 밖의 분량, 회차 간 동일 썸네일은 경고다. 동일한 그림 영역의 픽셀 중복은 이번 실행과 기존 발행 기록에서 검사한다. 비슷한 구도나 손실 압축으로 달라진 그림은 사람이 따로 확인한다.
- 대사에는 `text, type, speaker, x, y, align`을 둔다. type은 speech, caption, thought, sfx 중 하나다. 화자가 없으면 빈 문자열을 쓴다. x는 0~100, y는 -10000~10000이다. y가 0보다 작거나 100보다 크면 각각 컷 위·아래 여백에 표시한다. 정렬은 left, center, right 중 하나이며 선택 항목 size는 0.01~16이다.
- thumb와 src는 원고 폴더 기준 상대 경로다. 예를 들어 `thumb.png`, `panels/001.png`가 가능하다. 정지 PNG, JPEG, WebP를 사용하고 대소문자를 맞춘다. 절대 경로, 상위 이동, 링크·정션, URL, 역슬래시, 예약 장치 이름은 허용하지 않는다. 카탈로그에는 도구가 `series/ep01/`을 붙인다. 가져오기용 경로는 Android에서 붙인다.
- Android 코드 기준으로 그림 한 변은 65,535px 이하, 면적은 4,800만 픽셀 이하, 최대 1,000컷이다. ZIP 512 MiB, 압축 해제 합계 768 MiB, 파일당 64 MiB, 회차 JSON 2 MiB, 항목 1,024개 이하다. 앱에서 이미 가져온 회차의 정보량과 기기 여유 공간에 따라 추가 제한이 있을 수 있다.

## 진행 기록과 재발행

`--all`은 episode.json이 없는 시트 폴더를 건너뛴다. 시트별 메타데이터는 필요 없다. 미완성 원고를 보류하려면 선택 파일 `Webtoon/source/production/ep01.json`을 둘 수 있다.

```json
{
  "ready": false,
  "targetPanels": 60,
  "status": "작업 중",
  "stages": {
    "작화 일관성 검수": "미확인",
    "모바일 감상 테스트": "미확인"
  }
}
```

발행 대상은 ready를 true로 바꾸거나 생략한다. targetPanels는 목표치일 뿐이다. 없으면 남은 컷 수는 미정이다. 실제 검수 기록을 연결하려면 `--check`가 출력한 내용 해시를 위 객체의 `contentSha256`에 넣고 확인한 단계만 stages에 기록한다. 보고서에 사양 19절의 17단계가 나온다. 해당 판과 해시가 일치하지 않거나 기록이 없으면 미확인으로 표시한다. status는 작성자가 남긴 원문이다. 앱 등록, 사용자 평가, 기기 테스트는 자동 승인하지 않는다. 제작 메모와 지시문, 참조 경로 등은 배포 폴더와 분리해 관리한다.

| Webtoon 기준 경로 | 내용 |
|---|---|
| `release/ep01.zip` | 루트의 episode.json과 참조한 원본 파일만 각 1회 포함. 스마트폰에서 이 ZIP을 가져온다. |
| `source/publish/ep01.json` | 회차별 자동 저장 기록. 컷 ID별 픽셀 해시, 원본 규격과 범위, 버전, 바뀐 그림, 이전 ZIP 위치를 보관한다. |
| `release/history/ep01/<SHA-256>.zip` | 교체 전 ZIP의 바이트 사본. 출처 불명인 옛 ZIP도 별도로 보관하고 미확인으로 기록한다. |
| `release/manifest.json` | 확인한 최신 배포본과 합계, 실행 결과, 건너뛴 항목 및 오류를 기록한다. |
| `release/verification.md` | 회차·컷·파일·용량 합계, 경고, 제작 단계별 작성자 기록을 읽을 수 있다. |

실패하거나 중단되면 원인을 고치고 같은 명령을 다시 실행한다. 회차마다 원본을 다시 확인한다. 내용과 기존 ZIP 해시가 모두 일치하면 ZIP을 유지한다. 내용이 같은데 ZIP이 사라졌거나 손상됐다면 같은 판으로 복구한다. 내용 변경 시 이전 ZIP을 보관한 뒤 판을 올린다. 일부 실패 시 정상 발행한 ZIP은 유지하고 카탈로그 갱신은 보류한다. 오류가 난 회차에 이전 정상본이 있다면 보고서 합계에 그 판을 센다.

자체 검사는 source 안의 임시 폴더에서 기존 앱 WebP 두 개의 변경 없는 사본을 쓴다. Android Studio JBR이 있으면 실제 Archive·Episode·Json 클래스와 함께 ZIP을 검사한다. 해당 검사는 기기의 ImageDecoder, 화면 표시, 저장 공간과 앱 재실행 테스트를 포함하지 않는다.
