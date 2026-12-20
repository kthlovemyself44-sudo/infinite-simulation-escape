# 모바일판 v13 PWA 작업 안내

코드를 수정할 때는 아래 기준 커밋에 `source.patch`를 적용해 소스를 복원하세요. 일반 플레이는 Pages 주소의 기본 경로입니다. 같은 주소에 `?review=atlas`를 붙이면 전체 검토 화면을 볼 수 있습니다. 검토 모드는 일반 플레이와 별도로 저장합니다.

## 검토 모드는 소유자 기기에서만

검토판, 붕괴 검토판, 첫 임무 완료 검토판, 첫 탈출 이후부터 체험, 시험 상점, 초고속 테스트(`?review=...`, `?fast=3600`, `?showcase=...`, `?shoptest=1`)는 소유자 기기에서만 열립니다. 다른 기기에서는 이 주소도 일반 게임으로 시작합니다. 소유자 키로 한 번 `?owner=<키>`를 열면 그 기기에 표시가 저장되고, `?owner=off`로 지웁니다. 키는 저장소 밖에만 두고, 소스(`src/own-game/owner-gate.mjs`)에는 키의 SHA-256만 있습니다. 공개 저장소이므로 모드를 숨길 뿐 보안 장치는 아닙니다.

## 소스 복원

Git, Node.js, npm이 필요합니다. Node.js 26.13.0과 npm 11.20.0에서 빌드했습니다.

```sh
git init engine
git -C engine config core.autocrlf false
git -C engine fetch --depth=1 https://github.com/IvarK/AntimatterDimensionsSourceCode.git 5409e320cecef96a917cca1dfb68f1f183e499ca
git -C engine checkout -b mobile-v13-pwa FETCH_HEAD
git -C engine apply --check ../source.patch
git -C engine apply ../source.patch
cd engine
npm ci --no-audit --no-fund
```

## 빌드와 확인

엔진 폴더에서 빌드하세요.

```sh
env -u FIREBASE_CONFIG -u VUE_APP_STEAM NODE_OPTIONS='--require=./build/site-interfaces.cjs --max-old-space-size=4096' npm run build:release
```

Windows PowerShell에서는 다음 명령을 사용하세요.

```powershell
$env:FIREBASE_CONFIG = $null
$env:VUE_APP_STEAM = $null
$env:NODE_OPTIONS = '--require=./build/site-interfaces.cjs --max-old-space-size=4096'
npm.cmd run build:release
```

저장소 루트로 돌아와 새 출력 폴더를 만드세요.

```sh
cd ..
node build-pages.cjs engine web-next
python -m http.server 8000 --bind 127.0.0.1 --directory web-next
```

엔진의 `public/manifest.webmanifest`는 설치 정보를, `build/offline-worker.js`는 오프라인 동작을, `src/components/own-game/InstallGame.vue`는 게임의 설치 버튼을 관리합니다. Pages가 저장소 경로 아래에 사이트를 제공하므로 새 웹 리소스와 내부 링크에는 사이트 기준 상대 주소를 사용하세요.

작업이 끝나면 기준 엔진에 대한 전체 변경분을 갱신하세요. 엔진의 변경을 먼저 스테이징하면 다음 명령으로 패치를 만들 수 있습니다.

```sh
git -C engine diff --cached --binary --full-index --output=../source.patch
```

이후 `docs/`를 새 빌드로 교체하고 `source.patch`와 함께 커밋하세요. GitHub Pages는 `main` 브랜치의 `/docs`에서 배포합니다.

## 인장 아이콘과 세계 이름
- 인장 종류 아이콘은 `engine/src/components/SealNeonMark.vue` 한 곳에서 그린다: 색 원 테두리, 은은한 빛, 검은 바탕, 흰 수학 기호. 기호 윤곽선은 `recode-glyph-art.mjs`의 `mark`에 있고 Noto Serif KR(굵기 400, SIL OFL 1.1)에서 뽑았다. 고지는 `public/LICENSE.txt`에 있다. 종류별 색은 `own-game/seal-panel-labels.mjs`의 `SEAL_COLORS` 하나만 쓴다.
- 화면 글자에는 원작 캐릭터 이름을 쓰지 않는다: 관측소, 변형, 저장소, 검증, 기억, 불안정, 붕괴. 내부 id(teresa, effarig 등)는 그대로 둔다.
