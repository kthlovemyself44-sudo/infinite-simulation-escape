# 모바일판 v13 PWA 작업 안내

코드를 수정할 때는 아래 기준 커밋에 `source.patch`를 적용해 소스를 복원하세요. 일반 플레이는 Pages 주소의 기본 경로입니다. 같은 주소에 `?review=atlas`를 붙이면 전체 검토 화면을 볼 수 있습니다. 검토 모드는 일반 플레이와 별도로 저장합니다.

## 검토 모드는 소유자 기기에서만

검토판, Armageddon 진행 중 검토판, 첫 임무 완료 검토판, 첫 폭발 이후부터 체험, 시험 상점, 초고속 테스트(`?review=...`, `?fast=3600`, `?showcase=...`, `?shoptest=1`)는 소유자 기기에서만 열립니다. 다른 기기에서는 이 주소도 일반 게임으로 시작합니다. 소유자 키로 한 번 `?owner=<키>`를 열면 그 기기에 표시가 저장되고, `?owner=off`로 지웁니다. 키는 저장소 밖에만 두고, 소스(`src/own-game/owner-gate.mjs`)에는 키의 SHA-256만 있습니다. 공개 저장소이므로 모드를 숨길 뿐 보안 장치는 아닙니다.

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
- 화면 글자에는 원작 캐릭터 이름을 쓰지 않는다. 세계 이름은 아래 "화면 이름" 표를 따른다. 내부 id(teresa, effarig 등)는 그대로 둔다.

## 화면 이름: 파괴·폭발·종말 테마 (2026-12-20)
- 글자만 바꾼다. 내부 id, 저장 키, 수치, 그림은 그대로. 스크립트 명령어(`infinity`, `eternity`, `reality`)도 그대로.
- 게임 이름: 무한 아마겟돈 (페이지 제목, manifest name/short_name, 머리글, 정보 페이지). 앱 아이콘과 로고 그림은 그대로.
- 초반: 재부팅→재점화, 연산망(확장)→연쇄(확장), 시뮬레이션 탈출/탈출→폭발, 한계 돌파→임계 돌파, 초월→대폭발, 시간 변형→시간 붕괴. 자원: 연산량·비트→파괴력, 탈출 포인트(EX)→폭발 포인트(EX), 초월 포인트(EP)→대폭발 포인트(BP), 연구점→설계점, 무한 연산력→무한 파괴력, 변형 입자/변형된 시간→붕괴 입자/붕괴된 시간, 복제기·복제자→증식체(복제→증식), 유물 조각→잔해 조각. 장비 1-8: 기폭기, 증폭기, 확산기, 응축기, 점화기, 연쇄 코어, 충격 코어, 종말 시계. 클록 가속→폭주 가속, 연산 압축→임계 압축, 조립→설치.
- 세계 전(폭발 테마): 상위 현실→초신성, 현실 핵→초신성 핵, 회로 인장→폭발 인장, 현실 설비/가상 설비→초신성 설비/잔광 설비, 가상 연산력→가상 파괴력. 영구 특전은 그대로.
- 세계와 그 뒤(종말 테마): 세계 이름은 라틴어 로마자(2026-12-21): Omen, Pestis, Fames, Bellum, Mors, Iudicium, Armageddon(세계와 마지막 장). 뜻은 진행 방법에 한 번만 괄호로(Pestis(역병) 등). 조사는 소리 끝에 맞춘다: Omen은, Pestis는, Fames는, Bellum은, Mors는, Iudicium은, Armageddon은. 게임 이름 "무한 아마겟돈"과 엔진 업적 "죽음 0회", "수많은 죽음"은 한글 그대로. 근원 탐사/접속→계시 탐사/접속, 세계 운영→재앙 운영, 세계 신호/기록→징조/계시록, 탈출한 운영자→종말을 부른 자. "이그드라실"은 엔딩 후 시스템용으로 예약, 지금은 쓰지 않음.
- 인장 종류(화면 이름만): 시간→도화선, 무한→연쇄, 복제→증식, 팽창 그대로, 출력→충격파, 현실→폭심, 변형→섬광, 저주→균열 그대로, 동반→파편 (`recode-glyph-art.mjs` name, `RealityEntry.vue`·`RunRecords.vue` 이름표). 연금술 자원 이름은 따로라서 그대로(팽창이 이미 다른 자원 이름).
- 일부러 남긴 말: "불안정 적용 전 인장 레벨"(인장 불안정성), "완전 불안정화"(Iudicium 세계의 불안정화), 법칙 검증의 "검증", Bellum 세계 자원의 "기억"·"기억 조각", Pestis 세계 기능 "시간 저장소", 현실 기계·현실 파편·"X의 현실" 같은 일반 현실 낱말.
- 엠블럼 짝(그림은 그대로, 세계마다 엠블럼과 색): Omen 청록 나선, Pestis 노랑 육각 격자, Fames 흰 마름모 사슬, Bellum 주홍 톱니 조준, Mors 주황 사슬 고리, Iudicium 보라 거미줄 바퀴, Armageddon 청록 소용돌이. 지도 PLACES, 세계 패널 머리 엠블럼(52px), 머리 강조색이 같은 짝을 쓴다.
- 위쪽 획득 칸은 행동으로 읽는다: 폭발 시 획득(EX), 대폭발 시 획득(BP), 초신성 시 획득(핵). 목표 칸은 그대로.
- 이야기: `own-game/story.mjs` 한 곳. 진행 방법 맨 위와, 새 일반 게임(폭발·재점화·연쇄 전)에서 한 번만 뜨는 소개(닫기). 본 여부는 저장 밖 localStorage 키(`infinite-simulation-original:story-intro-seen`)라 저장 형식은 그대로.
- 영구 특전 칸은 `own-game/perk-effects.mjs`로 엔진 값의 효과 한 줄(칸 높이 74px). Omen 상점은 "현재 → 다음", Mors 해금 카드는 짧은 설명, Armageddon 은하 생성기는 다음 값.
- 단계 목표 진행도(8301d8c): `own-game/stage-progress.mjs`가 지금 단계의 목표(폭발까지, 경계 연산기, 대폭발, 시간 붕괴 해금, 초신성, Iudicium 시험, Armageddon 단계)를 고르고 `StageProgress.vue`가 막대와 %로 보여준다(연산·폭발·대폭발·도전·초신성·계시 탐사 묶음). 제목도 새 이름을 쓴다.

## 숫자 표기, 초기화, 확인, 업그레이드 효과 (2026-12-20)
- 숫자: 1000 미만은 그대로, 그 위는 과학적 표기(2.24e4). 지수는 100,000부터 천 단위 쉼표(3.47e1,515,000,000), 접미사·중첩 e 없음. 기본값 "Scientific", 기존 저장은 `player.options.scientificNotationV1` 플래그로 한 번만 바꾸고 이후 설정 선택은 유지(`core/storage/storage.js`). 셸의 `compactLiveValue`는 더 이상 줄이지 않음.
- 숫자는 잘리지 않음: `own-game/fit-numbers.mjs`가 칸보다 긴 숫자의 글자 크기를 줄이고(최소 55%), 요약 4줄은 `fit()`과 `is-stacked`(값이 길면 /s를 아래 줄로, 줄 높이 고정)로 처리.
- 자원 /s: 공식이 0이거나 실제 변화보다 작으면 최근 2-4초의 관측 변화(Decimal)를 씀. 상한 값은 "상한".
- 초기화 화면 깜빡임 없음: 엔진 전체 화면 초기화 애니메이션(폭발·대폭발·시간 붕괴·초신성)은 기본 꺼짐, 기존 저장은 `quietResetsV1` 플래그로 한 번만 끔. 초기화 타일은 칸 번호로 키를 줘서 종류가 바뀌어도 다시 만들지 않음.
- 확인: 드물고 큰 초기화만 두 번 누르기(`own-game/arm-confirm.mjs`): Armageddon, Armageddon 재시작, Armageddon 진입, 현재 초신성 다시 시작, Bellum·Iudicium 현실 시작, 암흑 연산기 소멸, 하위 세계 현실 진입. 폭발·재점화·연쇄·대폭발·증식 연쇄·최대·구매는 한 번에 실행, 자동화는 확인을 거치지 않음.
- 업그레이드 카드 효과 줄: `own-game/upgrade-effect.mjs`가 엔진 자신의 효과 공식과 formatEffect로 현재 값(반복 구매는 다음 값도)을 보여줌. 수치가 없는 해금형은 짧은 문구.
- 구간 저장: 소유자 메뉴 "구간 저장 불러오기"는 `?snapshot=1` 별도 레인을 열고 `public/snapshots/index.json`의 저장을 그 레인의 키에만 씀(오프라인 진행 없이 저장 당시 그대로). 일반 저장은 건드리지 않음.
- 세계 엠블럼과 계시 탐사 지도: 지도는 소유자 원화 그대로(`engine/public/zones-map.webp`, 930x756으로 잘라 Gemini 표식은 잘려 나감) 위에 세계마다 투명한 탭 영역과 세계 색 이름을 얹는다(`RegionExplorerMap.vue`의 PLACES: 중심, 탭 크기, 이름 위치). 잠긴 세계는 어두운 반투명 원과 자물쇠, 선택은 얇은 테두리만(빛 번짐 없음). 다른 곳의 엠블럼은 `own-game/world-emblems.mjs`의 평면 선 그림(`WorldEmblem.vue`, 세계 엠블럼 색 한 색, 필터·그림자 없음).
