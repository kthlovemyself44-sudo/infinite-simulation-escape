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

## 숫자 표기, 초기화, 확인, 업그레이드 효과 (2026-12-20)
- 숫자: 1000 미만은 그대로, 그 위는 과학적 표기(2.24e4). 지수는 100,000부터 천 단위 쉼표(3.47e1,515,000,000), 접미사·중첩 e 없음. 기본값 "Scientific", 기존 저장은 `player.options.scientificNotationV1` 플래그로 한 번만 바꾸고 이후 설정 선택은 유지(`core/storage/storage.js`). 셸의 `compactLiveValue`는 더 이상 줄이지 않음.
- 숫자는 잘리지 않음: `own-game/fit-numbers.mjs`가 칸보다 긴 숫자의 글자 크기를 줄이고(최소 55%), 요약 4줄은 `fit()`과 `is-stacked`(값이 길면 /s를 아래 줄로, 줄 높이 고정)로 처리.
- 자원 /s: 공식이 0이거나 실제 변화보다 작으면 최근 2-4초의 관측 변화(Decimal)를 씀. 상한 값은 "상한".
- 초기화 화면 깜빡임 없음: 엔진 전체 화면 초기화 애니메이션(탈출·초월·시간 변형·상위 현실)은 기본 꺼짐, 기존 저장은 `quietResetsV1` 플래그로 한 번만 끔. 초기화 타일은 칸 번호로 키를 줘서 종류가 바뀌어도 다시 만들지 않음.
- 확인: 드물고 큰 초기화만 두 번 누르기(`own-game/arm-confirm.mjs`): 붕괴, 붕괴 재시작, 붕괴 진입, 현재 상위 현실 다시 시작, 기억·불안정 현실 시작, 암흑 연산기 소멸, 하위 세계 현실 진입. 탈출·재부팅·연산망·초월·복제망·최대·구매는 한 번에 실행, 자동화는 확인을 거치지 않음.
- 업그레이드 카드 효과 줄: `own-game/upgrade-effect.mjs`가 엔진 자신의 효과 공식과 formatEffect로 현재 값(반복 구매는 다음 값도)을 보여줌. 수치가 없는 해금형은 짧은 문구.
- 구간 저장: 소유자 메뉴 "구간 저장 불러오기"는 `?snapshot=1` 별도 레인을 열고 `public/snapshots/index.json`의 저장을 그 레인의 키에만 씀(오프라인 진행 없이 저장 당시 그대로). 일반 저장은 건드리지 않음.
- 세계 엠블럼과 근원 탐사 지도: 지도는 소유자 원화 그대로(`engine/public/zones-map.webp`, 930x756으로 잘라 Gemini 표식은 잘려 나감) 위에 세계마다 투명한 탭 영역과 세계 색 이름을 얹는다(`RegionExplorerMap.vue`의 PLACES: 중심, 탭 크기, 이름 위치). 잠긴 세계는 어두운 반투명 원과 자물쇠, 선택은 얇은 테두리만(빛 번짐 없음). 다른 곳의 엠블럼은 `own-game/world-emblems.mjs`의 평면 선 그림(`WorldEmblem.vue`, currentColor 한 색, 필터·그림자 없음).
