# RPGG- · 막차에 없는 이름

캐릭터 261명의 원화와 이야기를 관리하는 Windows 도감과, 같은 인물들의 단편을 읽는 Android 앱 **막차서재**를 함께 개발합니다.

[메인 스토리](세계관%20설정집/메인%20스토리.md) · [세계지도](세계관%20설정집/세계지도.png) · [인물 목록](세계관%20설정집/인물%20목록.md) · [웹툰 사용법](Webtoon/읽어보기.md) · [3D 캐릭터 미리보기](3D/미리보기/)

## 휴대폰에 설치하기

**[막차서재 1.0 설치 ZIP 다운로드](https://github.com/YoonJeongGo/RPGG-/raw/refs/heads/main/Webtoon/release/막차서재-카톡용.zip)** · Android 9 이상 · 약 128MB

휴대폰에서 ZIP을 풀고 안에 있는 `막차서재.apk`를 설치하면 두 편을 오프라인으로 읽을 수 있습니다. Git으로 복제한 폴더에서 ZIP을 사용하려면 Git LFS를 설치한 뒤 `git lfs pull`을 실행하세요.

<details>
<summary>설치 파일 SHA-256 확인</summary>

- ZIP `7c6fa56a9ba27a5e78314cb4175d5fe29be929436d9f52573c327061dfe310c8`
- APK `78c468fcff9d3e479321bffe344192c1936e20710eac0ecf0b21c764fb882bc5`

</details>

## PC에서 도감 열기

Windows에서 저장소를 내려받고 프로젝트 루트에서 실행합니다. Python 3.10 이상과 Pillow가 필요합니다.

```powershell
python -m pip install Pillow
python -X utf8 app/server.py
```

데이터가 포함되어 있어 별도의 초기화나 원화 입고 작업 없이 열 수 있습니다. PC 앱은 로컬 서버를 사용합니다. 도감에서 설정을 수정하면 이 폴더의 파일이 바뀝니다. 개인 메모나 미공개 수정이 들어간 파일은 공개 커밋 전에 확인하세요.

| 경로 | 내용 |
| --- | --- |
| [app](app/) | PC 도감, 인물 관계도, 세계지도, 제작 관리, 웹툰 평가 연동 |
| [보관함](보관함/) | 캐릭터별 대표 그림과 제작 자료, 프로필, 세계관 원본 데이터 |
| [개별 원화](개별%20원화/) | 정면·후면·전투 준비·평타 3컷과 추가 원화 등 1,741장 |
| [3D 캐릭터](3D/미리보기/) | 루에드·묵연·시온·라엘의 얼굴과 전신, 이동 및 전투 준비 영상 |
| [세계관 설정집](세계관%20설정집/) | 본편 11장, 인물 261명의 개인편, 관계 341건, 퀘스트 369개 등 집필 자료 |
| [제작현황.json](제작현황.json) | 제작 단계별 보유 자료와 남은 작업 |
| [Webtoon](Webtoon/) | 안드로이드 앱, 감상 화면, 작화, 원고, 발행 도구와 테스트 |

## 막차서재

캐릭터 탭에서 금색 체크가 붙은 인물을 누르면 해당 웹툰이 열립니다. 시온의 **세 번째 매듭**과 키르의 **맨 뒤의 첫 박자**를 각 50컷씩 수록했습니다. [50편 연재 기획](Webtoon/source/연재기획.md) 중 나머지 48편은 기획 단계입니다.

<p>
  <img src="Webtoon/test/android/highFace.png" alt="캐릭터 선택 화면" width="220">
  <img src="Webtoon/test/android/improved.png" alt="시온 편" width="220">
  <img src="Webtoon/test/android/secondNative.png" alt="키르 편" width="220">
</p>

### 빌드와 검증

[Android 빌드 환경](Webtoon/android/README.md)을 준비한 뒤 아래 명령을 실행합니다. 배포용 앱은 Android 9 이상에서 동작합니다.

```powershell
python -B -X utf8 Webtoon/source/publish.py --all --check
python -B -X utf8 Webtoon/build_apk.py --version-code 4 --version-name 1.0
```

결과물은 `Webtoon/android/out/`에 생성됩니다. 기존 앱을 업데이트하려면 같은 서명 키와 더 높은 버전 코드가 필요합니다. 서명 키, 개인 평가 기록, 로컬 백업, 캐시와 임시 빌드는 저장소에서 제외했습니다.

[도감 사용법](보관함%20사용법.txt) · [회차 발행 안내](Webtoon/source/PUBLISH.md) · [웹툰 검수 기록](Webtoon/검수결과.md) · [작업 기록](작업%20진행%20기록.md)

