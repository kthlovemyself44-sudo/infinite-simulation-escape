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
- 초반: 재부팅→재점화, 연산망(확장)→연쇄(확장), 시뮬레이션 탈출/탈출→폭발, 한계 돌파→임계 돌파, 초월→대폭발, 시간 변형→시간 붕괴. 자원: 연산량·비트→파괴력, 탈출 포인트(EX)→폭발 포인트(EX), 초월 포인트(EP)→대폭발 포인트(BP), 연구점→설계점, 무한 연산력→무한 파괴력(엔진 문구의 "무한력"도 자동화·생산 배율 문구 변환에서 "무한 파괴력"; "경계 동력"은 쓰지 않음), 변형 입자/변형된 시간→붕괴 입자/붕괴된 시간, 복제기·복제자→증식체(복제→증식), 유물 조각→잔해 조각. 장비 1-8: 기폭기, 증폭기, 확산기, 응축기, 점화기, 연쇄 코어, 충격 코어, 종말 시계. 클록 가속→폭주 가속, 연산 압축→임계 압축, 조립→설치.
- 세계 전(폭발 테마): 상위 현실→초신성, 현실 핵→초신성 핵, 회로 인장→폭발 인장, 현실 설비/가상 설비→초신성 설비/잔광 설비, 가상 연산력→가상 파괴력. 영구 특전은 그대로.
- 세계와 그 뒤(종말 테마): 세계 이름은 라틴어 로마자(2026-12-21): Omen, Pestis, Fames, Bellum, Mors, Iudicium, Armageddon(세계와 마지막 장). 뜻은 진행 방법에 한 번만 괄호로(Pestis(역병) 등). 조사는 소리 끝에 맞춘다: Omen은, Pestis는, Fames는, Bellum은, Mors는, Iudicium은, Armageddon은. 게임 이름 "무한 아마겟돈"과 엔진 업적 "죽음 0회", "수많은 죽음"은 한글 그대로. 근원 탐사/접속→계시 탐사/접속. (재앙 운영·징조/계시록·종말을 부른 자는 2026-12-21에 시스템째 삭제, 아래 "엔진에 없는 자체 시스템 삭제".) "이그드라실"은 엔딩 후 시스템용으로 예약, 지금은 쓰지 않음.
- 인장 종류(화면 이름만): 시간→도화선, 무한→연쇄, 복제→증식, 팽창 그대로, 출력→충격파, 현실→폭심, 변형→섬광, 저주→균열 그대로, 동반→파편 (`recode-glyph-art.mjs` name, `RealityEntry.vue`·`RunRecords.vue` 이름표). 연금술 자원 이름은 따로라서 그대로(팽창이 이미 다른 자원 이름).
- 일부러 남긴 말: "불안정 적용 전 인장 레벨"(인장 불안정성), "완전 불안정화"(Iudicium 세계의 불안정화), Bellum 세계 자원의 "기억"·"기억 조각", Pestis 세계 기능 "시간 저장소", 현실 기계·현실 파편·"X의 현실" 같은 일반 현실 낱말.
- 엠블럼 짝(그림은 그대로, 세계마다 엠블럼과 색): Omen 청록 나선, Pestis 노랑 육각 격자, Fames 흰 마름모 사슬, Bellum 주홍 톱니 조준, Mors 주황 사슬 고리, Iudicium 보라 거미줄 바퀴, Armageddon 청록 소용돌이. 지도 PLACES, 세계 패널 머리 엠블럼(52px), 머리 강조색이 같은 짝을 쓴다.
- 위쪽 획득 칸은 행동으로 읽는다: 폭발 시 획득(EX), 대폭발 시 획득(BP), 초신성 시 획득(핵). 목표 칸은 그대로.
- 이야기: `own-game/story.mjs` 한 곳. 진행 방법 맨 위와, 새 일반 게임(폭발·재점화·연쇄 전)에서 한 번만 뜨는 소개(닫기). 본 여부는 저장 밖 localStorage 키(`infinite-simulation-original:story-intro-seen`)라 저장 형식은 그대로.
- 영구 특전 칸은 `own-game/perk-effects.mjs`로 엔진 값의 효과 한 줄(칸 높이 74px). Omen 상점은 "현재 → 다음", Mors 해금 카드는 짧은 설명, Armageddon 은하 생성기는 다음 값.
- 단계 목표 진행도(8301d8c): `own-game/stage-progress.mjs`가 지금 단계의 목표(폭발까지, 경계 연산기, 대폭발, 시간 붕괴 해금, 초신성, Iudicium 시험, Armageddon 단계)를 고르고 `StageProgress.vue`가 막대와 %로 보여준다. 2026-12-21부터 기본 연산 칸에서만 보인다(9d8e232의 압축형 막대). 제목도 새 이름을 쓴다.
- 첫 엔딩 뒤(`player.yggdrasil.unlocked`): 목표는 이그드라실 것(`own-game/ygg/stage-goal.mjs` `yggStageGoal`, 단계 `yggdrasil`, 초록 테두리). 진행 중인 패널 도전·시련이 있으면 그 목표, 아니면 e3e15 밑 "YG 획득까지", 둘째 엔딩 뒤 "다음 YG 배율까지"(지수의 다음 10배, 로그 진행), Arbor가 열렸으면 "시련 n단계까지"(가장 낮은 시련 단계), 아니면 "다음 패널까지"(열린 가장 새 패널 Cinis..Ramus의 끝 목표 e1e17..e1e20, 메모에 패널 이름). 값은 파괴력 지수, 진행 = 지수 ÷ 목표 지수. 맨 위 상태 줄도 "이그드라실 바퀴 진행 중" + 도전·시련 이름 + " · 광폭" + " · 시간 붕괴"(`yggRunStatus`). 열기 전 플레이어는 Armageddon 목표·상태 줄 그대로.
- 엔딩 뒤 시간 정지 버그(2026-12-21 고침): AD는 업적 188(게임 끝)을 얻으면 모든 플레이 시간 기록을 멈추는데(`game.js`), 간격 자동 구매는 `realTimePlayed - lastTick`을 읽어서 이그드라실이 열린 뒤 자동 구매가 하나도 사지 않았다. 이제 `!Achievement(188).isUnlocked || isYggUnlocked()`일 때 시간이 흐른다. 열기 전 게임은 그대로.
- 패널 한 번짜리 업그레이드를 산 뒤: 위 줄 "적용 중", 아래 줄 "구매 완료"(전에는 "구매 완료"가 두 번, `YggdrasilPanel.vue`).

## 숫자 표기, 초기화, 확인, 업그레이드 효과 (2026-12-20)
- 숫자(2026-12-21 개정): 1e8 미만은 천 단위 쉼표의 일반 숫자(3,000; 12,345,678; 1000 미만의 소수는 그대로, 예 ×1.55), 1e8부터 과학적 표기에 소수 두 자리(1.00e8). `core/format.js`의 `formatPlainRange`가 format·formatInt·formatFloat·formatPostBreak와 셸의 `formatWallet`에 모두 적용(인장 레벨 3,000 포함). 지수는 100,000부터 천 단위 쉼표(3.47e1,515,000,000), 접미사·중첩 e 없음. 기본값 "Scientific", 기존 저장은 `player.options.scientificNotationV1` 플래그로 한 번만 바꾸고 이후 설정 선택은 유지(`core/storage/storage.js`). 셸의 `compactLiveValue`는 더 이상 줄이지 않음.
- 숫자는 잘리지 않음: `own-game/fit-numbers.mjs`가 칸보다 긴 숫자의 글자 크기를 줄인다(최소 55%). 요약은 아래 "요약 표" 참고.
- 자원 /s: 공식이 0이거나 실제 변화보다 작으면 최근 2-4초의 관측 변화(Decimal)를 씀. 상한 값은 "상한".
- 초기화 화면 깜빡임 없음: 엔진 전체 화면 초기화 애니메이션(폭발·대폭발·시간 붕괴·초신성)은 기본 꺼짐, 기존 저장은 `quietResetsV1` 플래그로 한 번만 끔. 초기화 타일은 칸 번호로 키를 줘서 종류가 바뀌어도 다시 만들지 않음.
- 확인: 드물고 큰 초기화만 두 번 누르기(`own-game/arm-confirm.mjs`): Armageddon, Armageddon 재시작, Armageddon 진입, 현재 초신성 다시 시작, Bellum·Iudicium 현실 시작, 암흑 연산기 소멸, 하위 세계 현실 진입. 폭발·재점화·연쇄·대폭발·증식 연쇄·최대·구매는 한 번에 실행, 자동화는 확인을 거치지 않음.
- 업그레이드 카드 효과 줄: `own-game/upgrade-effect.mjs`가 엔진 자신의 효과 공식과 formatEffect로 현재 값(반복 구매는 다음 값도)을 보여줌. 수치가 없는 해금형은 짧은 문구.
- 구간 저장: 소유자 메뉴 "구간 저장 불러오기"는 `?snapshot=1` 별도 레인을 열고 `public/snapshots/index.json`의 저장을 그 레인의 키에만 씀(오프라인 진행 없이 저장 당시 그대로). 일반 저장은 건드리지 않음.
- 세계 엠블럼과 계시 탐사 지도: 지도는 소유자 원화 그대로(`engine/public/zones-map.webp`, 930x756으로 잘라 Gemini 표식은 잘려 나감) 위에 세계마다 투명한 탭 영역과 세계 색 이름을 얹는다(`RegionExplorerMap.vue`의 PLACES: 중심, 탭 크기, 이름 위치). 잠긴 세계는 어두운 반투명 원과 자물쇠, 선택은 얇은 테두리만(빛 번짐 없음). 다른 곳의 엠블럼은 `own-game/world-emblems.mjs`의 평면 선 그림(`WorldEmblem.vue`, 세계 엠블럼 색 한 색, 필터·그림자 없음).

## 연산 줄, 요약 표, 인장 창, 업적 단계, 그래프, 깜빡임 (2026-12-21)
- 연산 줄(`OperationsPanel.vue`, 760px 이하 규칙은 `public/own-game.css`): 이름·배율 | 보유량과 그 아래 /s(가장 넓은 칸) | 가격과 그 아래 "N개 · 파괴력". 숫자는 한 줄, 넘치면 글자만 줄어듦. 줄 어디를 눌러도 구매: 살 수 있으면 다음 10개 단위까지, 아니면 살 수 있는 만큼(`buyAsManyAsYouCanBuy`). 낱개/묶음 설치 토글, "수동 구매로 전환", 신호 추적 상자는 없앰(연속 연산 켜고 끄기는 설정 쪽 버튼에 남음). 최대 구매와 자동화는 그대로. 잠긴 줄은 잠긴 이유를 보여줌(9d8e232).
- 연산 경계·시간 연산기·블랙홀의 깜빡임 대책 복원(4207b43 뒤, 2026-12-21): 경계 연산기 8줄은 늘 목록에 있고, 기본 연산의 "첫 경계 연산기" 상자는 경계 연산기가 한 번 열리면 다른 저장을 불러올 때까지 다시 나오지 않음. 다음 해금 상자, 경계·시간 연산기 줄의 열림·구매 가능, "모두 최대 구매", 초입방체, 블랙홀 구매·최대·해금 버튼은 모두 0.8초 유지(`createSteady`), 연산기별 자동 구매 칸은 한 번 보이면 유지. 누르면 실제 상태를 다시 확인. 세로로 쌓인 요약 표의 값 칸도 3초 예약 폭을 씀(쌓인 모양에서 값이 좌우로 흔들리던 문제). 측정(아틀라스, 자동 구매 모두 켬, 연속 연산 끔, 375px, 화면당 5초, 두 번): 요소 삽입·삭제는 4207b43 그대로일 때 기본 연산 1-2, 시간 연산 1-3, 블랙홀 1-3(첫 경계 연산기 상자가 붙었다 떨어짐) → 모든 화면 0. 남은 버튼 상태 바뀜은 실제 자동 초기화 주기(약 2.5초)를 따름.
- 자동화 묶음 머리(2026-12-21): 큰 제목 옆 체크 상자는 그 묶음의 마스터 스위치. 켤 수 있는 자동 구매기(해금됨, 시간 연산기는 그 연산기도 열림)가 모두 켜져 있으면 체크, 모두 꺼져 있으면 빈칸, 일부면 대시(indeterminate). 누르면 모두 켜기(대시·빈칸일 때) 또는 모두 끄기, 잠긴 것은 건드리지 않음. 엔진의 묶음 스위치(`Autobuyer[key].isActive`, 기본 연산기는 접힌 표시일 때만 쓰임)도 같이 켜고 끔. 개별 칸은 실제로 작동할 때만 체크(묶음 스위치가 꺼져 있으면 빈칸), 묶음 스위치가 꺼진 상태에서 하나를 켜면 스위치를 켜고 그 하나만 켬(`ControlPanels.vue` `setRowActive`, `toggleGroup`).
- 연속 연산(2026-12-21 소유자 정정): 보유량 칸은 실제 보유량과 /s만(8번 줄은 실제 보유량). 켜져 있으면 가격 칸은 엔진 버튼처럼 연속 구매 수(소수 둘째 자리, `continuumValue`)와 "연속 구매", 폭주 가속 버튼도 엔진처럼 "연속 N". 머리말은 엔진 문구 "연속 구매가 모든 연산기의 생산량을 결정합니다.", 열 이름 "연속 구매". 10개 설치 배율은 머리에, 임계 압축 버튼 아래 "현재 압축 배율 ×N"(늘 붙어 있음, 초기화 때 ×1). 재점화·연쇄 확장 카드의 "보유 N개"는 조건 판정에 쓰는 적용량 그대로.
- 블랙홀 칸(`SealPanels.vue`, 이름은 소유자가 나중에 바꿈; 글자는 `own-game/black-hole-status.mjs`): 1·2번마다 상태(가동 중 · N 뒤 멈춤 / 대기 중 · N 뒤 가동 / 일시정지 / 역가속 / 상시 가동 / 자동 방출 중 / 시간 저장 중), 가동률, 99.99%를 넘으면 상시 가동, 2번은 1번이 가동하는 동안에만 타이머가 흐른다는 규칙과 다음 가동 설명(엔진 bh2Status를 옮김). 조작: 일시정지/재개(역가속 설정이면 역가속), 자동 일시정지 방식(엔진 선택지), 자동 방출(Ra 해금 시), 블랙홀마다 반복 강화 3개(대기 20% 단축, 배율 35%, 지속 30%; 현재 값과 핵 가격), 최대 구매. 잠김: 1번은 핵 100개 해금 버튼(2번 잠김 카드는 엔진에 없어 뺌). 역전 블랙홀 슬라이더(엔진 BlackHoleChargingSliders, V 반전 + 상시 가동일 때)는 Pestis 칸에서 이 칸으로 옮김: "게임 속도 ÷N (적용 중/꺼짐)", 적용 안 될 때 이유(일시정지 필요 / Iudicium 현실), 허수 강화 24 잠금이면 잠금 문구, Mors 간접 효과 안내. 맨 아래 우리 그림(`BlackHoleVisual.vue`, 캔버스 260px, 입자 120개 이하): 꺼짐이면 느림, 1번 가동이면 빠르고 밝게, 2번도 가동이면 더, 상시 가동이면 고정된 빛, 역전이면 바깥으로 흐름. 탭이 숨거나 화면 밖이면 멈추고, 동작 줄이기 설정이면 정지 화면. DOM을 바꾸지 않아 깜빡임 측정에 안 잡힘.
- 위쪽 머리(모든 탭, 콘텐츠 위): 폭발·대폭발·초신성 칸. 초신성 칸은 엔진 버튼처럼 예상 핵(증폭 포함, 상한), 이번 초신성 실제 시간 기준 핵/분, 인장 레벨과 다음 레벨까지 %(레벨 10,000부터 % 없음). 칸 높이 72px 고정. 엔진은 핵/분 최고 기록을 저장하지 않으므로 "최고"는 없음. 그 아래 블랙홀 한 줄(1·2번 상태와 남은 시간, 일시정지, 방출 켜짐/꺼짐), 블랙홀이 없거나 Armageddon·Iudicium 시험 중이면 없음. 머리는 콘텐츠와 함께 스크롤됨(360px 화면에서 고정하면 화면의 40%를 차지).
- 증식체 칸(2026-12-21 소유자 규칙: 엔진에 없는 정보·기능은 넣지 않음): 원래 칸에 엔진의 조건부 두 줄만 더함. Mors 무한 보상으로 상한이 1.80e308을 넘으면 "연구 192 없이 상한 N (×배율, 연구 31이면 기본/뒤)"와 추가 증식 연쇄 수, 다음 추가 상한. 합성 재료 지수(exponential)가 있으면 "EX ×N"(증식체가 주는 EX 배율). 앞서 넣었던 최고값·한계까지 시간·추가분 출처는 엔진 칸에 없어 뺌.
- Armageddon 직전 완성 검토판(`?review=atlas&phase=pre-armageddon`, 소유자 기기 메뉴만, 별도 저장): `escape-review.js` `applyPreArmageddonPreset`이 엔진 목록(업적·비밀 업적, 팽창·초신성·허수 강화, 특전, Omen·Mors·Fames 해금, 특전 상점)으로 채우고 Pelle는 열렸지만 진입 전. 첫 시작에 `finishPreArmageddonStart`가 인장 5개 장착 + 5개 보관, 합성 재료를 상한까지, 자동 구매는 구매만 켜고 초기화 자동(폭발·대폭발·초신성·재점화·연쇄·특이점 등)은 끔, 연속 연산 켬. 저장 문자열: 저장 폴더 `05-pre-armageddon-complete.txt`.
- Armageddon 진입 버튼(일반 게임 포함): 누르면 "되돌릴 수 없는 진입" 경고와 "진입 확인"/"취소"(엔진의 확인 창과 같은 역할). 진입 중에는 머리 상태 줄 "Armageddon 진행 중 · 엔딩까지 나갈 수 없음".
- "Infinite" 버그(소유자 휴대폰, 잔광 설비 "초신성 핵 상한 Infinite"): format.js가 아니라 엔진의 표기 규칙(`core/notations.js` `Settings.isInfinite`)이 원인. 엔진은 무한을 깬 뒤에도 기본 도전 중이면 1.8e308 이상인 모든 값을 "Infinite"로 썼다(Armageddon 안의 도전에서 핵 상한, BP, 가격까지). 이제 무한을 한 번도 깨지 않았을 때만 "Infinite"(표시만; 도전 중 파괴력은 어차피 1.8e308에서 멈춤). 같이 고침: `formatFloat`가 Decimal을 Number로 바꾸다 오류를 내던 것, `formatInt`(Standard 표기)가 1.8e308 이상 Decimal을 Infinity로 쓰던 것(`atLeast`는 Decimal 그대로 비교).
- 효과 줄(2026-12-21 소유자 휴대폰): "현재 ×… → 다음 ×…"는 `EffectText.vue`로 화살표마다 나뉜 조각이 되어 카드가 좁으면 화살표에서 줄바꿈, 한 조각도 넓으면 fit-numbers로 글자만 줄어듦(카드 밖으로 넘치지 않음). 초신성·잔광 설비, 폭발·대폭발 업그레이드, 붕괴, 특전, 세계 상점 카드가 모두 사용. fit-numbers는 유지 크기라도 넘치면 다시 맞추고(같은 길이의 다른 글을 재사용하던 요소), 패널을 연 첫 프레임에도 맞춤. 360·390px, 49개 화면에서 넘침 0.
- 자원 표기: "초신성 핵 (RM)"(요약 표, 서랍; 그래프 칩은 다른 칩처럼 "초신성 핵 RM"; 숫자 뒤 단위는 "초신성 핵" 그대로). 가상 파괴력은 엔진처럼 초신성 핵 줄 안에 "RM + iMi"(따로 된 줄 없음, 잔광 설비 패널 줄은 유지). 요약 표는 모든 탭·하위 탭의 머리에 있음(49개 화면 확인), Armageddon 중에는 현실 파편·BP·EX·파괴력.
- 자원 색(엔진 색 체계): 엔진 변수 이름과 어두운 테마 값을 `.own-shell`에 둠(엔진 stylesheet는 불러오지 않음): 파괴력 --color-antimatter #2196f3, EX --color-infinity #ff9800, BP·시간 파편 --color-eternity #b341e0, 붕괴 입자·붕괴된 시간 --color-dilation #64dd17, 초신성 핵·특전점 --color-reality #0ba00e, iM --color-reality-light #d5ffd7, 현실 파편·잔해 --color-pelle--base crimson, 암흑 물질·에너지·특이점 --color-laitela--accent 흰색, 증식체 엔진 강조색 #03a9f4. 요약 표 값, 서랍, 초기화 칸 테두리, 그래프 선이 이 색. 설정에서 고른 파괴력·EX·BP 색이 우선.
- Armageddon 균열 이름(2026-12-21): 허공(EX 소모), 부식(증식체 소모, 엔진 Decay; 예전 "Armageddon"은 세계 이름과 겹쳐 바꿈), 혼탁(부식 균열 충전량 소모), 재귀(BP), 모순(붕괴된 시간). 스트라이크 보상 "부식 개방", 배율표 "Armageddon 스트라이크: 부식 균열". 세계·자원·초기화 이름과 겹치지 않음(인장 종류 "균열"은 저주 인장의 이름으로 남음).
- Armageddon 강화 이름(`own-game/final-region-rules.mjs`, 엔진 설명에서, 모두 다름): 반복 5개 = 기본 연산기 배율, 게임 속도 배율, 인장 레벨 상한, 무한 파괴력 전환율, 연쇄 효과 배율. 단발 23개(엔진 id 0-22; 엔진에 24번째는 없음): 0 Permanent autobuyers for Antimatter Dimensions 1-4 = 기본 연산기 1~4 영구 자동 구매; 1 Permanent autobuyer for Dimension Boosts = 재점화 영구 자동 구매; 2 Keep autobuyer upgrades after Armageddon = 자동 구매기 강화 유지; 3 Permanent autobuyers for Antimatter Dimensions 5-8 = 기본 연산기 5~8 영구 자동 구매; 4 Permanent autobuyer for Antimatter Galaxies = 연쇄 영구 자동 구매; 5 Permanent autobuyer for Tickspeed upgrades = 폭주 가속 영구 자동 구매; 6 Keep Infinity upgrades = 폭발 업그레이드 유지; 7 Dimension Boosts no longer reset anything = 재점화가 아무것도 초기화하지 않음; 8 Keep Break Infinity upgrades = 임계 돌파 업그레이드 유지; 9 Permanent autobuyers for Infinity Dimensions = 경계 연산기 영구 자동 구매; 10 Keep Infinity Challenge unlocks and completions = 무한 도전 해금·완료 기록 유지; 11 Galaxies no longer reset Dimension Boosts = 연쇄가 재점화를 초기화하지 않음; 12 Permanent autobuyers for Replicanti upgrades = 증식체 업그레이드 영구 자동 구매; 13 Replicanti Galaxies no longer reset on Infinity = 폭발해도 증식 연쇄 유지; 14 Keep Eternities = 대폭발 횟수 유지; 15 Keep Time Studies and Time Theorems = 현실 법칙 연구·설계점 유지; 16 Replicanti permanently unlocked = 증식체 영구 해금; 17 Keep Eternity upgrades = 대폭발 업그레이드 유지; 18 Permanent autobuyers for Time Dimensions = 시간 연산기 영구 자동 구매; 19 Keep Eternity Challenge completions = 대폭발 도전 완료 기록 유지; 20 Keep Dilation upgrades = 시간 붕괴 업그레이드 유지; 21 Keep Tachyon Particles = 붕괴 입자 유지; 22 Replicanti Galaxies no longer reset anything = 증식 연쇄가 아무것도 초기화하지 않음.
- 지수 표기(2026-12-21 소유자): 지수 1e5 이상은 쉼표(e100,000), 1e9 이상은 엔진 표기대로 다시 e("e1.895e10"). 기본값 `player.options.notationDigits` comma 5 · notation 9; 예전 기본값 16인 저장은 불러올 때 한 번 9로(`nestedExponentV1`), 플레이어가 고른 다른 값은 유지. 설정 > 화면에 엔진의 두 기준(3~15, "지수 1eN 이상")과 예시. 360px 49개 화면·서랍에서 넘침 0, 깜빡임 0.
- 요약 표: 주요 자원과 패널별 자원 줄(무한 파괴력·증식체 등)이 같은 격자를 쓴다. 이름(오른쪽 정렬) | 값(왼쪽) | /s(작고 흐리게), 모든 줄 같은 글자 크기, 줄 높이 고정. 파괴력도 한 줄(그 /s가 생산). 한 줄에 안 들어가면 모든 격자가 함께 2줄형(/s를 값 아래)으로 바뀐다. 폭은 캔버스로 재고 최근 3초의 가장 긴 값으로 칸을 잡으며, 2줄형에서 돌아오는 것은 여유 24px와 4초가 지난 뒤에만(`OwnGameShell.vue` `layoutSummaries`).
- 업그레이드 카드 효과 줄 색: 주황(살 수 있음)·구매한 카드는 카드 글자색으로 조금 굵게, 어두운 카드는 밝은 중성색(`ExpansionPanels.vue` `.xp-effect`, `RealityUpgradeDeck.vue` `.rup-value`).
- 부드러운 빨강: 큰 테두리·채움은 #b5545c 하나, 작은 글자는 #d98a8a. 도전 카드(테두리, 완료 표, 다시 도전), 업적 3단계, 확인 덮개, 실행 나가기, Armageddon 타일과 지역 판, 변이 상점의 구매 칸.
- 인장 창: 보관함·장착·후보 인장을 누르면 아래에서 창이 열린다(이름, 위치, 종류, 레벨, 희귀도와 등급 일반~천상, 효과와 값). 보관함은 장착·보호·분해·정제, 장착은 장착 해제, 후보는 닫기만(`SealPanels.vue`).
- 업적 단계(에이전트 B): `own-game/achievement-tiers.mjs`, `achievement-tiers-run.mjs`, `AchievementTierSheet.vue`. 1-4단계, 색 1 초록 2 노랑 3 빨강(#b5545c) 4 보라, 엔진 보상은 1단계에만. 진행은 저장 칸의 `player.achievementTiers`(엔진 기본 player와 합쳐짐, 완전 초기화로 지워짐). 설계표는 `docs-dev/achievement-tiers.md`(docs/ 밖이라 페이지에 올라가지 않음).
- 그래프(에이전트 C): `own-game/graph-store*.mjs`, `ResourceGraph.vue`. 처음부터 보임, 초당 20개 표본, 저장 칸마다 30일(최근은 촘촘히, 오래된 것은 묶어서) IndexedDB에 크기 상한과 함께 저장, 불러오기·초기화·백업 복원 때 지움. 오프라인 계산도 기록, 계산 없는 공백은 선을 끊음. 한 번에 한 자원, 로그/선형, 기간(1분~30일), 초기화 표시, 이번 회차 최대, 길게 누르면 시각과 값. y축 글자는 10px 미만으로 줄이지 않고 긴 값은 두 줄(가수 / e지수)로 쓰며 그때 눈금 수를 줄임.
- 깜빡임 대책(소유자 휴대폰 녹화, 자동 구매와 0.1초 자동 초기화): (1) 화면 갱신은 초당 최대 10번(`core/ui.js` `dispatchUpdate`, 화면만, 게임 논리는 그대로). (2) 버튼의 살 수 있음·구매함 상태는 켜짐은 바로, 꺼짐은 0.8초 유지된 뒤에만 보임(`own-game/steady.mjs` `createSteady`·`steadyView`; 연산 줄, 클록, 임계 압축, 초기화 카드, 빠른 실행, 경계 연쇄, 위쪽 획득 칸, 폭발·대폭발 업그레이드 카드). 누르면 실제 상태를 다시 확인. (3) 한 번 보인 경계 연쇄 칸과 줄은 다른 저장을 불러올 때까지 내리지 않고 잠김으로 표시(초기화마다 붙었다 떨어지던 원인). (4) `fit-numbers.mjs`는 글이 예약 길이보다 길어지거나 칸이 바뀔 때만 다시 재고, 짧아진 뒤 3초가 지나야 줄임. 측정(아틀라스, 연속 연산 끔, 자동 구매 모두 켬, 375px, 화면당 5초): 요소 삽입·삭제 초당 약 20-90 → 0, 버튼 상태 바뀜 초당 약 20 → 약 1(실제 폭발·대폭발 주기), 레이아웃 이동 40초에 1013번(합 7.48) → 5초에 3-8번(합 0.01 안팎, 대부분 탭 전환과 획득 칸 글자).
- 9d8e232 병합: 그 커밋의 단계 진행 막대, 초기화 카드(재점화·연쇄 확장, 조건과 요약 버튼), 잠긴 연산 줄의 이유, 정수 표기 횟수, 줄 묶음 테두리와 색은 그대로 받고, 연산 줄의 칸 배치(잘림 없음, /s 아래), 요약 표, 부드러운 빨강은 이 작업의 것을 썼다.

## 엔진에 없는 자체 시스템 삭제 (2026-12-21)
- 지운 것(엔진 수치를 하나도 바꾸지 않던 자체 시스템): 법칙 실험실(폭발 메뉴, 법칙 3종 검증), 재앙 운영 메뉴 전체(하위 세계, 법칙 이식, 계시 접속, 안정화 결과 = 계시 안정화와 엔딩 카드 "종말을 부른 자"), 자원 징조·계시록(요약 줄, 생산 출처 문구, 그래프 계열 omen/rev), 통계의 "검증한 법칙", 진행 백업 파일의 `world` 칸, 묶인 자체 업적 5개(proof, world, stable, 숨은 mirror, coldproof), 관련 CSS. `own-game/world-rules.mjs` 파일 삭제.
- 확인 근거: world-rules.mjs는 import가 없고 엔진 전역(player, Currency 등)을 읽거나 쓰지 않았다(파일 머리 주석도 "host economy를 읽거나 쓰지 않음"). 비용·목표·생산·획득에 닿는 코드 없음.
- 옛 데이터: 레인별 `<laneKey>:world:v1` localStorage 값은 읽지 않고 그대로 둔다(지우지 않음). 유틸 저장의 earned에 남은 지운 업적 id는 불러올 때 걸러진다(`normalizeUtility`의 IDS). 그래프 IndexedDB의 omen/rev 열은 id로 맞추므로 무시된다. 게임 저장(player)에는 이 시스템 데이터가 없어서 저장 형식은 그대로.
- 첫 화면: atlas·complete 검토 레인은 이제 기본 연산에서 시작(예전 계시 접속), escape 검토 레인도 기본 연산(예전 법칙 실험실). "첫 임무 완료 검토" 레인 이름과 링크는 검토 레인이라 그대로.
- 남긴 것(엔진 기능이거나 UI만): 법칙 합성(연금술), 영구 특전, 시간 버퍼(블랙홀), 인장, 계시 탐사의 세계들, 검토 레인, 소유자 게이트, steady/fit UI, 업적 단계표, 자체 업적의 나머지(엔진 효과 없음, 단계표가 module·clock·rate·escape·boundary를 씀), 그래프, 이야기 소개, 외형 상점(엔진 상점 탭 기반), ProtocolMark 그림(다른 패널이 씀).

## 이그드라실 시안 (`?review=yggdrasil`, 2026-12-21)
- 화면은 `YggdrasilReview.vue`(탭 전환, 초기화 확인), `YggdrasilPanel.vue`(세계수와 다섯 패널), `YggdrasilResearch.vue`(연구 60개, 갈림길 4개, 다시 고르기), `YggdrasilCircuit.vue`(뿌리 회로 6×6, 블록 43개 6종). 값은 모두 `own-game/yggdrasil-mock.mjs`의 시안 값이고 별도 저장(`infinite-simulation:yggdrasil-review:v1`, 레인 yggdrasil-review). 엔진 코드(src/core)와 일반 게임은 건드리지 않는다: 메뉴 묶음과 아래 버튼 줄의 "이그드라실"은 이 주소와, 일반 레인에서는 첫 엔딩 뒤(`player.yggdrasil.unlocked`)에만 보인다.
- 자원 이름과 코드(소유자 결정, 2026-12-21 개명): 이그드라실 YG, 키니스 파편 CN, 게르멘 입자 GM, 라딕스 물질 RX, 라무스 포인트 RU, 문디 핵 MD, 연구 화폐 아르보르 정리 AT. 코드는 `YGGDRASIL_CODES` 한 곳, 이름은 같은 파일의 패널 정의(`resource`)와 연구 화폐 `YGGDRASIL_LEAF`. 회로의 증폭 블록 5개도 자원 이름을 쓴다. 패널 머리, 가격, 이정표·도전·시련 목표, 획득 계수, 연구 머리와 비용에 코드가 붙는다. 엔진·자체 코드(AM, IP/EX, EP/BP, RM, iM, TP, DT, TT, ST, PP, DM, DE, RS)와 겹치지 않음을 확인함(엔진 영문 뉴스 문구의 "chess GM"은 자원 코드가 아님). 옛 이름(잔불·수액·양분·나이테·씨앗·잎, EM·SP·NU·TR·SD·LF)은 쓰지 않는다.
- 자원 표시(AD 규칙: 천체 고유 자원은 그 탭에서만, 주 화폐만 어디서나): 모든 탭 위의 공통 요약 칸에는 주 자원 옆에 이그드라실 YG 한 줄만 더한다(`resource-summary.mjs`의 "yg", 값은 `readYggdrasilBalance` 또는 `YggdrasilReview`의 `balance` 이벤트). CN·GM·RX·RU·MD·AT는 요약 칸에 넣지 않는다. 각 패널 머리에는 그 패널 자원 하나만(세계수 YG와 획득 계수, Cinis CN, Germen GM, Radix RX, Ramus RU, Arbor Mundi MD), 연구 머리에는 AT만, 뿌리 회로에는 자원 잔고가 없다. 다른 자원은 그 화면에서 쓰거나 조건이 될 때만(가격, 목표, 상한) 보인다. 모든 자원을 늘어놓던 이그드라실 지갑은 없앴다. 연구 화폐 AT는 연구 탭의 "아르보르 정리 구매" 카드에서 패널 자원으로 산다(가격은 그 카드 안에서만 보임).
- 연구·뿌리 회로 실제 구현(2026-12-21, 브랜치 ygg-research): 저장은 `player.yggdrasil.research`(bought, at, spentAt, atBought, respecPending)와 `player.yggdrasil.circuit`(blocks, links, memory, paused, grid). 기본값과 불러오기 복구는 `own-game/ygg/research-state.mjs`(player.js와 storage.js에 한 줄씩), 연구와 AT 가격은 `ygg/research.mjs`(효과는 `registerYggEffect("research")`, 더하기 값은 `researchAdd`), 회로 평가는 `ygg/circuit.mjs`(1/6단계 단위, 키니스 파편 블록 이웃은 0.5단계, 위상 순서·순환은 이전 값, 틱당 180 하위 단계 상한, 오프라인 10초 단계 최대 8640·초기화 1시간 6번), 게임 틱 연결은 `ygg/circuit-tick.mjs`(game.js 한 줄), 엔진·CORE 동작은 `ygg/actions.mjs`(CORE는 `provideYggCore({...})`로 채움; 없으면 안전한 빈 동작). 데이터는 설계 파일 사본 `ygg/data.mjs`. `ygg/effects.mjs`는 CORE가 바꿀 임시본. 열림: 연구 = 세계수 이정표 1, 회로 = 이정표 3, `?review=yggdrasil`에서는 둘 다 열리고 시안 AT 120을 한 번 받는다. 검사: `node tools/ygg-research-check.mjs`, `node tools/ygg-circuit-check.mjs`.
- 깜빡임: 패널 머리의 잔고 칸은 12ch 고정 폭(자릿수가 바뀌어도 이름과 /초가 움직이지 않음). 360 px에서 8개 탭 레이아웃 이동 0. 숫자 표기는 아래 "이그드라실 숫자 표기".

## 이그드라실 실제 코어 (브랜치 ygg-core, 2026-12-21)
- 코드: `engine/src/own-game/ygg/` — `data.mjs`(설계 `yggdrasil-data.mjs` 그대로 복사, 하나뿐인 원본), `core-state.mjs`(`player.yggdrasil` 기본값과 불러오기 정리 `normalizeYggCore`), `effects.mjs`(효과 등록 `registerYggEffect`, `yggEffect(name)`, 엔진 고리 `yggTimes`/`yggPow`/`yggRestriction`), `core.mjs`(YG·CN·GM·RX·RU·MD 식, 초기화, 장치, 업그레이드, 이정표, 패널 도전, 시련), `hooks.mjs`(EX·BP·붕괴 입자·붕괴된 시간 고리), `view.mjs`(화면용 읽기 전용 모양). 연구·회로·부가 기능은 각자 `research-state.mjs`·`extras-state.mjs`로 같은 `player.yggdrasil` 아래에 붙인다.
- 잠김 규칙: `player.yggdrasil.unlocked`가 true가 아니면 모든 고리가 받은 값을 그대로 돌려준다(계산 없음). 확인: 04·05 저장(그리고 각각 Armageddon에 들어간 상태)을 기존 빌드와 새 빌드에서 50 ms × 2000틱 돌려 player 전체(yggdrasil, lastUpdate 제외)가 같음.
- 고리 위치: 잔해 `pelle.js remnantsGain`, 현실 파편 `realityShardGain`, Armageddon 강화 가격 `PelleUpgradeState/RebuyablePelleUpgradeState.cost`, EX `game.js gainedInfinityPoints`(두 경로), BP `gainedEternityPoints`, 게임 속도 `getGameSpeedupFactor`, 시간 정리 생성 `getTTPerSecond`와 구매 `time-theorems.js`, 증식체 `replicanti.js totalReplicantiSpeedMult`, 붕괴 입자 `dilation.js getTP`, 붕괴된 시간 `getDilationGainPerSecond`(두 경로), 은하 생성기 `galaxy-generator.js gainPerSecond`, 균열 충전 `rifts.js fill`, 연산기 배율·파괴력 지수 `antimatter-dimension.js getDimensionFinalMultiplierUncached`. 틱은 `game.js`의 `Pelle.gameLoop` 바로 뒤(`yggTick`, 잠김이면 부르지 않음).
- 초기화가 지우는 것: 잔해, 현실 파편, Armageddon 강화(단발은 world-13/18/24가 지키는 0~5/6~14/15~22번 제외, 반복 전부), 균열 5개(충전, 켜짐, reducedTo, percentageSpent), 공격 진행(progressBits), 은하 생성기(열림, 소비·생성 은하, 단계, 희생), Armageddon 기록 3개, 그리고 `Pelle.armageddon(false)`로 Armageddon 안의 진행 전부, 시간 연구 되돌리기, EX와 EX 배율 구매 0. 남는 것: RM, 붓기 총량, 업적(엔진 규칙대로 특전 achievementGroup5가 있으면), 특전, 설비, 세계 해금, 인장 보관함 등 Armageddon 전의 모든 것과 이그드라실 자원 전부.
- 첫 엔딩 뒤 재생 막기: `game-end.js endState`는 unlocked이면 0. 첫 엔딩은 한 번 재생되고 끝에서 이그드라실이 열리며(`ending.mjs openYggdrasil`) 그 바퀴가 첫 이그드라실 초기화가 된다(`wire.mjs onYggdrasilOpen`).
- 검토 레인 `?review=yggdrasil`: Armageddon 직전 완성 프리셋 + 붕괴 모양 Armageddon + unlocked + 기록 e5e15(EX e3.2e13, BP e8.9e10)로 시작(`escape-review.js applyYggdrasilReviewPreset`). 옛 시안이 남긴 이 레인 저장(unlocked 없음)은 새로 시작한다. 일반 레인은 unlocked false.
- 연결(`wire.mjs`, game.js가 한 번 불러옴): 연구·회로의 `provideYggCore`에 실제 함수, 초기화 고리(연구 `onYggResetResearch`, 회로 `circuitPersonalBest`, 부가 기능 `yggLoopFinished`), 초기화 중 `resetExtrasOnYggdrasil`, 오프라인 초기화 제한 `yggOfflineResetAllowed`, 오프라인 패널 생산 효율. `progress.mjs`는 코어 상태를 직접 읽는다.
- 효과 이름 합치기: 연구/부가 기능 이름 `ipPow`→`ipExponent`, `ramusBranch`→`branchEffect`, `dt`→`dilatedTime`, `panelResources`→cn·gm·rx·ru·md(`effects.mjs ALIASES`). `antimatterExponent`, `riftEffect`(균열 효과, `hooks.mjs yggRiftEffect`), `generatorPrice`, `repeatPrice.<패널>`, `branchEffect.<자원>`, `burialRx`, `riftCharge:<균열>`. 더하기 이름은 `yggBonus`(연구는 매장·오프라인을 %p로 넘김).
- 도전 제한: IC 모양 도전은 `infinity-challenges.js isRunning`에 `yggRestriction("icN")`을 더해 엔진의 IC 규칙을 그대로 쓴다(cinis-c1 IC8, germen-c1 IC3, germen-c2 IC5, radix-c1 IC4, ramus-c2 IC1, arbor-c1 IC6, arbor-c2 IC2). radix-c2는 균열 충전, 균열 효과(`RiftState.canBeApplied`), 균열 이정표(`isEffectActive`)를 끈다.
- 화면: Radix RM 붓기(누르고 있는 동안), Ramus 단계 올리기, 세계수 자동화(world-14 자동 Armageddon: 잔해 획득 기준, world-19 자동 초기화: YG 기준, world-34 평균 기준). 검토 레인에만 "검토용: 기록 복원"(기록을 e9e15로, `escape-review.js restoreYggdrasilReviewRecords`, 레인 밖에서는 거부).
- 검사: `node tools/ygg-core-check.mjs`, `ygg-research-check.mjs`, `ygg-circuit-check.mjs`, `ygg-circuit-live-check.mjs`, `ygg-wild-rules-check.mjs`, `ygg-offline-check.mjs`, `ygg-extras-check.mjs`, `ygg-placement-check.mjs`, `ygg-guide-check.mjs`, `ygg-autobuyer-check.mjs`(머리 없는 엔진: 업적 188 + 이그드라실 열림이면 시간이 흐르고 1번 연산기 자동 구매가 2초 안에 산다, 잠김이면 AD처럼 멈춤), e9e15 너머 진행은 `ygg-past-end-loops.mjs`(아래 절).

## 이그드라실 숫자 표기 (브랜치 ygg-format, 2026-12-21)
- 이그드라실 화면의 모든 수는 AD 자체 표기 함수(`core/format.js`)를 값의 종류별로 쓴다: `own-game/ygg/format.mjs` 한 곳. 보유·획득·누적·상한·목표량 `yggAmount` = format(x, 2), 가격 `yggCost` = format(x, 2)(AD Pelle 강화 formatCost; 둘 다 0이 아닌 1 미만 값은 소수 둘째 자리), 초당 `yggRate` = format(x, 2, 2), 배율 `yggMult` = formatX(x, 2, 2)("×16.78 → ×26.84", AD처럼 × 앞), 지수 배율 `yggPow`, 횟수·레벨·단계 `yggInt` = formatInt, 점수·전력 `yggNumber` = format(x, 2, 자리), 비율 `yggPercent` = formatPercents, log10으로 든 값(부은 RM, 기록, 도전·시련 목표 파괴력) `yggPow10` = format(10^x, 2). 그래서 1e8 미만은 쉼표 정수(1,603), 그 위는 표기 설정(기본 Scientific)을 따른다.
- 설명·도움말·안내·업적 글의 숫자는 데이터 글자를 그대로 두고 화면에 낼 때 `yggText`가 바꾼다("e9e15"·"9e15"는 format, "4.7%"는 formatPercents, 나머지 정수는 formatInt, 소수는 적힌 자리수로 format). 라틴 글자·숫자·"-"에 붙은 수(IC8, W4, log10, world-14)는 이름이라 그대로. 엔진이 없으면(Node 검사) 글자 그대로. data.mjs의 `goalText`는 쓰지 않고 패널이 도전 목표를 format으로 낸다.
- 범위: 셸 요약의 YG 줄, 다섯 패널과 세계수(업그레이드, 반복, 이정표, 도전·시련, 되살아난 효과, 상한·충전 막대), 연구와 AT, 뿌리 회로(미리보기 %, 점수, 요약, 발견, 분석), 기록·통계·배율 분석, 이그드라실 업적, 도움말과 회로 안내, 단계 목표 막대(이그드라실 목표는 "현재 / 목표 파괴력"을 format으로, %는 formatPercents), 옛 화면의 이그드라실 카드(증식 가속·저장, 연구 305~308, 세계수 가지). 오프라인 요약은 원래 엔진 formatPseudo 규칙 그대로. 엔딩 전 화면은 바뀌지 않음(골든 11개 동일).
- 검사: `node tools/ygg-format-check.mjs` — 이그드라실 UI 파일에 손으로 만든 toFixed/toLocaleString/toPrecision/toExponential/Intl.NumberFormat이 없는지(허용 목록 5개와 이유는 파일 안), 1603.25·47315.13·693.71·9199.67·1e5·1e10·1e300·e1e17이 AD format/formatInt와 같은지, 다른 표기에서도 따라가는지.
- `source.patch`의 CR 0: 9126c12 패치에는 core.mjs, extras-data.mjs, placement-state.mjs, research-state.mjs의 줄끝 CR이 들어 있었다(1114개). 이 네 파일을 LF로 바꿔 다시 만들었다(내용 같음, 5409e32에 적용한 트리와 엔진 트리 해시 같음).

## 엔딩 (2026-12-21, 이그드라실 공개 후 모든 레인)
- 첫 엔딩: 우리 셸은 엔진의 탭 바와 고정 레이어(GameUiComponentFixed)를 쓰지 않으므로 `own-game/end-sequence.mjs`와 `OwnEndSequence.vue`가 `GameEnd.endState`/`END_STATE_MARKERS`로 엔진 순서를 그대로 그린다: 메뉴·하위 메뉴 이름이 `Pelle.transitionText`로 엔진의 끝 단어로 바뀜(위치별 0.1 지연), TAB_START_HIDE부터 1.5~2.9 순서로 숨김(visibility, 자리 유지), INTERACTIVITY_DISABLED부터 본문·메뉴 inert, FADE_AWAY부터 어두워짐, CREDITS_START부터 엔진 `CreditsDisplay`(원작 제작진 그대로) + 이 게임 제작 블록이 올라감(엔진 노래 audio/credits.mp3), SHOW_NEW_GAME에 처음부터 다시(`NG.startNewGame`), SPECTATE_GAME에 게임 보기/엔딩 보기(creditsClosed). 예전 셸의 2.5에서 creditsEverClosed를 켜던 멈춤은 없앴다. END 숫자는 format.js 그대로.
- 공개(소유자 승인 2026-12-21): `flag.mjs yggLive`는 항상 true. 모든 레인에서 크레딧 뒤 SHOW_NEW_GAME에 새 게임 대신 이그드라실이 열린다(`ending.mjs YGG_OPEN_AT_END_STATE = 13.5`, 안내 문구). 그 뒤 메뉴 묶음·하위 탭(`OwnGameShell yggdrasilOpen`, 열린 패널은 다른 화면에서도 따라감), 공통 요약의 YG, 이그드라실 업적 줄과 도움말(`UtilityPanels`, unlocked일 때만)이 일반 레인에서 보인다. 엔딩 전에는 바뀌는 것이 없다(골든: 04·05 저장이 main 빌드와 같음).
- 엔진의 새 게임은 통계 화면(기록 > 통계)의 "처음부터 다시 시작"(확인 창, `NG.startNewGame`)에 남는다. 첫 엔딩을 본 뒤에만 보인다.
- 크레딧은 한 번만(소유자 결정 2026-12-21): 엔진은 INTERACTIVITY_DISABLED부터 저장하지 않으므로, 크레딧이 시작될 때 `extras.creditsSeen`을 켜고 저장된 이 슬롯의 저장에 그 표시만 써 넣는다(`ending.mjs persistCreditsMark`; 나머지는 엔진이 마지막으로 저장한 그대로). 엔딩 중(`player.isGameEnd`)에 저장된, 크레딧을 아직 안 본 저장은 불러온 뒤 붕괴부터가 아니라 CREDITS_START(4.5)부터 이어서 재생하고 평소 지점(13.5)에서 이그드라실이 열린다(`noteLoadedSave`, `storage.js` 한 줄). 크레딧을 이미 본 저장은 엔딩 첫 틱에 바로 열린다. 엔진 크레딧처럼 건너뛰기는 없다.
- 검토 전용 조작(`검토용: 기록 복원`, 연구 시안 AT, 레인 프리셋)은 `?review=yggdrasil`에만 남는다.
- 소유자 검토판 2개(소유자 기기 메뉴만, 별도 저장 `atlas-ygg-pre-end-review` / `atlas-ygg-complete-review`, `own-game/ygg/review-lanes.mjs`). 둘 다 `applyYggdrasilReviewPreset` 모양에서 시작하고, 나머지는 첫 시작에 엔진이 프리셋을 읽은 뒤 문서화한 상태 편집(game.js 첫 시작 고리):
  - "이그드라실 직전"(`?review=atlas&phase=ygg-pre-end`): 이그드라실 잠김, 크레딧 안 봄, 자동 구매 끔, 반물질 차원 2~8 비움, 파괴력과 Armageddon 기록은 엔딩 시작점보다 10^4 아래. 엔딩 시작점은 game-end.js 식을 이분 탐색(배정밀도 때문에 9e15보다 12 아래). 1차원은 배율이 자리 잡은 1.5초 뒤 엔진 생산으로 맞춘다(`schedulePreEndSizing`, 생산 10^(시작점 − 2)/초). 이 크기에서는 생산과 log10이 10의 정수 거듭제곱이라 엔딩은 약 35초 뒤 시작(측정 35초, 간격 3이면 140초 넘음). 그 뒤 엔진 엔딩 순서(붕괴 약 70초 + 크레딧 180초)를 실제 경로로 거쳐 이그드라실이 열린다.
  - "완전 클리어"(`?review=atlas&phase=ygg-complete`): 이그드라실 열림, 5개 패널 열림, 모든 단발 강화, 반복 강화는 상한까지(상한 없는 것은 30레벨, 패널 자원은 3레벨 더 살 만큼), 모든 이정표와 도전, 시련 25/25, Ramus 가지 EX와 20단계, Radix 붓기 상한, 연구 52개(갈림길마다 첫 선택), 9×9 회로에 블록 43개와 광폭 블록 6개(`complete-layout.mjs`, `tools/ygg-placement-lib.mjs` bestLayout arbor 광폭으로 담금질, 광폭 약 139%; respec·ygg-reset·bury·pause로 가는 연결은 뺌), 광폭 모드 켬, 조합 19/19와 단서 14/14, 두 엔딩 모두 봄, 엔진 업적 전부(18줄째 181~188 포함)와 셸 업적·숨은 업적 전부(이 레인의 utility 키), 이그드라실 업적 줄 전부, 파괴력 e1.2e25. 회로의 최대 구매 블록이 살 수 있는 반복 강화를 바로 사므로 세계수 반복 강화는 다음 YG가 모이면 다시 살 수 있다.
- Pelle 대사: 셸에는 대사 표시가 없었다. `OwnQuote.vue`가 Armageddon 안(Pelle.isDoomed)에서 엔진 대사 큐(`ui.view.quotes.current`)를 보여 주고, 줄을 매번 다시 읽어 word-shift 글자 섞임이 그대로 움직인다.
- 두 번째 엔딩: 시련 완료 수/25에 따라 셸의 붉은 기운(`.own-shell[data-ygg-restore]`, `--ygg-restore`)이 걷히고 메뉴 이름이 섞인 끝 단어에서 원래 이름으로 돌아온다(`endLabel`, 첫 엔딩의 반대). 25번째 완료에서 시작할 때 `secondEndingSeen`을 켠다(새로고침해도 다시 안 나옴). 이야기 6줄 → 크레딧(60초, 건너뛰기) → "세계를 다시 심은 자"와 통계(총 플레이 시간, 이그드라실 초기화, 최단 바퀴, 최고 YG, 시련 25/25) → 계속하기 / 처음부터 다시(확인 창, `NG.startNewGame` 경로, 이번 기록은 `extras.finishedRuns`에 남김).
- 통계 화면(기록 > 통계)에 "첫 엔딩 다시 보기", "두 번째 엔딩 다시 보기"(본 엔딩만). 다시 보기는 저장을 바꾸지 않는다(첫 엔딩은 자체 시계로 같은 그림, END 숫자는 안 바뀜).

## e9e15 너머의 수 (이그드라실 준비, 2026-12-21, 브랜치 bignum-1221)
- 방식: break_infinity.js 2.0.0을 그대로 두고(정확한 버전으로 고정, `package.json` "2.0.0", lockfile 같음, MIT) `own-game/decimal-range.mjs`가 글자 경로만 연다. break_infinity는 지수를 JS 수로 들고 계산에서는 지수를 자르지 않아서 e9e15를 넘어도 이미 계산은 된다. 막혀 있던 것은 toString/toJSON/toExponential/toFixed가 지수 9e15부터 "Infinity"를 쓰던 것(저장이 1e9e15로 줄어듦)뿐이라, 그 지수 이상인 유한한 값에서만 새 글자를 쓰고 그 아래는 원래 함수를 그대로 부른다. 지수 1e21부터는 "4.86e+1e+25"처럼 지수를 JS e 표기로 쓰고 fromString은 정확히 그 모양만 따로 읽는다. 2^53(약 9.007e15)부터 지수 자체는 유효숫자 약 16자리(1e25에서 지수 간격 약 2e9).
- break_eternity.js(2.2.2, MIT)는 재 보고 쓰지 않았다: 큰 값을 log10 double로 들어서 break_infinity와 e1e6에서 8e-10, e1e9에서 3e-6, e1e15에서 78%(상대) 다르고, mul+add 반복이 약 20배 느렸다. 그래서 "e9e15 아래 동작 동일"을 지킬 수 없다.
- 상한: 엔진의 1e9e15 상한 3곳(생산 상한 `cappedProductionInNormalChallenges`, `Player.infinityLimit`, `Currency.matter`)은 `decimalLimit()`을 쓴다. 엔딩 후 플래그는 이그드라실 하나뿐(`player.yggdrasil.unlocked`, `decimal-range.mjs pastEndUnlocked`): 켜지면 상한이 1e(1e300)으로 올라가고 `GameEnd.endState`는 0(엔딩 연출이 다시 시작되지 않음). 플래그가 꺼진 저장은 예전과 똑같이 e9e15에서 끝난다. 켜는 곳: 첫 엔딩이 이그드라실을 열 때, 검토 레인 `?review=yggdrasil`, 소유자 검토 레인 `?review=atlas&phase=bignum`(붕괴 검토판 + 플래그, 별도 저장). 예전 bignum 레인이 쓴 `player.yggdrasilUnlocked`는 불러올 때 한 번 `player.yggdrasil.unlocked`로 옮기고 지운다(`storage.js`).
- 기록 화면의 `decimalPair`(`own-game/utility-state.mjs`)는 지수 1e300까지 받는다(전에는 9e15 넘으면 "측정 범위 밖"). 9e15 아래 결과는 같다.
- 저장: e9e15 이상 값이 하나라도 있으면 저장 문자열이 "InfiniteArmageddonBignumSavefileFormat…"(`serializer.js` "bignum savefile")이고, localStorage에서는 `<laneKey>:bignum` 키에 쓴다(있으면 먼저 읽음). 기본 키에는 e9e15 아래의 마지막 저장이 남고, 다시 e9e15 아래로 저장하면 bignum 키를 지운다. 예전 빌드는 이 문자열을 풀지 못해 가져오기에서 "Could not load the save (format unrecognized or invalid)."로 거부하고, bignum 키는 읽지도 쓰지도 않는다(예전 빌드에는 버전 검사가 없어서 이보다 친절한 문구는 불가). e9e15 아래 저장은 형식이 그대로라 예전 빌드에서도 열린다.
- 검사 도구(저장소 `tools/`, 엔진을 Node에서 화면 없이 돌림, `tools/headless/`): `bignum-golden.mjs`(예전/새 엔진 같은 시드·시계로 진행, 주요 자원·연산기 양·player 전체 해시 비교), `bignum-past-end.mjs`(플래그 켜고 e9e15 넘어 생산), `bignum-range.mjs`(e1e16~e1e25 AM, IP e1e22, EP e1e20 상태 편집 후 진행·표기·저장 왕복), `bignum-saves.mjs`(저장 호환), `bignum-offline.mjs`(8시간 오프라인), `bignum-perf.mjs`(Chrome DevTools 프로토콜로 4배 CPU 제한 틱 시간, `--scan bignum-ui-scan.js`로 360px 넘침·깜빡임·표기 검사). 새 의존성 없음(Node 내장 WebSocket과 설치된 Chrome 사용).
- ygg-core에 합침(2026-12-21): 검사 도구는 합친 트리에서 통과(`bignum-saves.mjs`에 4번 검사 추가: 예전 플래그 `yggdrasilUnlocked`가 든 저장을 불러오면 `player.yggdrasil.unlocked`가 켜지고 예전 필드가 없어짐). `bignum-golden.mjs`/`bignum-saves.mjs`의 `--old`는 비교할 예전 엔진 폴더(5409e32 + 비교할 `source.patch`, node_modules 연결)다.

- `bignum-range.mjs`는 넣은 파괴력에 맞는 파괴력 지수 배율도 함께 넣는다. 생산 소프트캡(7a66a03)이 생긴 뒤로 배율 없이 넣은 값은 상한보다 높아 늘지 않는다. 플레이어가 실제로 닿는 상태에서 계속 느는지는 `ygg-past-end-loops.mjs --panel-states`가 본다(`ygg-core-check`가 부른다). 바퀴 중간에 CN을 쓰거나 가지 단계를 올려 배율이 내려가도 상한 시작점은 그 바퀴 안에서 내려가지 않는다(`hooks.mjs heldSoftcapStart`, 2026-12-22: 전에는 Germen 시작에서 CN을 다 쓰면 파괴력이 403초 멈췄다. 고친 뒤 4~6초). 다음 바퀴에 새로 잡는다.
- `bignum-saves.mjs --old`가 큰 수 저장 형식을 아는 엔진(c38675f부터)이면 그 저장을 읽고 지키는지, 모르는 엔진이면 거절하는지 본다.
- 자원 서랍("자원 +N")의 "RM + iM" 칸은 365 px부터 두 칸을 쓰고, `data-fit`으로 글자 맞춤을 받는다(`fit-numbers.mjs`는 자식 요소가 있는 칸을 건너뛴다). 검사: `bignum-perf.mjs --scan summary-scan.js`(가장 긴 숫자로 요약과 서랍의 넘침, 잘림, 겹침).

## 이그드라실 e9e15 너머 실제 진행 (2026-12-21)
- 파괴력 지수(`antimatterExponent`)는 반물질 차원 배율과 함께 반물질 차원 생산의 틱 속도 몫에도 걸린다(`antimatter-dimension.js productionPerSecond`의 `yggPow(Tickspeed.perSecond, "antimatterExponent")`). 둠 끝 상태에서 반물질 지수는 거의 다 틱 속도에서 온다(틱 속도 log 약 1.1e15 × 8단계, 차원 배율 log 약 1.2e9): 배율에만 걸면 world-2 레벨 8에서도 지수가 그대로였다. 잠김이면 같은 객체를 돌려주므로 일반 플레이는 그대로(골든 확인).
- `revive.mjs withoutRevived`는 접두사별 결과를 되살린 목록이 바뀔 때까지 재사용한다(엔진이 업적·연구·업그레이드 검사마다 Pelle 목록을 물어서, 되살린 것이 생긴 뒤 틱 시간의 30%가 이 필터였다).
- 진행 검사: `node tools/ygg-past-end-loops.mjs --save <sim-jump-game-end.txt> [--loops 6] [--minutes 20] [--fresh-minutes 60]`(화면 없이 `?review=yggdrasil` 레인). 바퀴마다 둠 끝 상태(e9e15, 균열·은하 생성기 가동)에서 시작하고(표시된 상태 편집: 새 둠 진행은 테스트로 돌릴 수 없을 만큼 김) 이그드라실 상태는 이어 받아 게임 시간 N분 진행 → 실제 `yggReset` → 살 수 있는 업그레이드를 싼 것부터 산다. 이어서 world-2 레벨별(표시된 레벨 편집) 도달 지수와 Cinis 목표 e1e17 대비 진행률, `--fresh-minutes`로 초기화 직후 빈 둠에서 단순 플레이어가 간 거리. 검사: 매 게임 분 지수가 움직임(e9e15·e1.45e16에서 멈춤 없음), YG 식 지수 ×10당 ×5, IP·EP·잔해·현실 파편·은하 생성기 값이 유한, 레벨이 오르면 지수가 1% 넘게 오름.
- 측정(2026-12-21, 6바퀴 × 게임 20분, 50 ms 틱): x 9.79e15/9.79e15/5.23e16/7.45e16/8.82e16/1.09e17, YG 1/1/3/10/11/20(누적 46), 바퀴마다 화면 없이 약 22초, 멈춤 0(분당 x 증가 3.6e13~4.0e14). world-2 레벨 0/8/16/24/32/47에서 5분 뒤 x 9.87e16/1.46e17/2.15e17/3.18e17/4.70e17/9.76e17(Cinis 목표 e1e17 넘김). 초기화 직후 빈 둠에서 단순 플레이어는 10분 안에 x 6.75e8까지 가고 60분까지 그대로(균열·은하 생성기·팽창을 하지 않음): 실제 한 바퀴 시간은 Pelle 전체 진행이 필요해 아직 재지 않았다. 모든 패널 이정표를 채운 검토 상태에서는 빈 바퀴가 몇 초 만에 상한 e1e300에 닿는다(값은 유한, 균형 조정 필요).

## 이그드라실 균형 (2026-12-21)
- 길이: T = 50일(공개 플레이 37개: 첫 현실 → IU25 약 50일), 전체 1.5 × T = 75일. 패널 몫(AD 천체 간격): Cinis 0.10(5일, Teresa–Nameless), Germen 0.09(4.5일, V), Radix 0.38(19일, Ra), Ramus 0.51(25.5일, Lai'tela + 허수), Arbor 0.42(21일, Pelle). 목표는 뿌리 회로를 쓰는 플레이어 기준.
- 데이터(`own-game/ygg/data.mjs`, 설계 초안과 같은 한 파일): `DESIGN_T = 50`, κ = (T ÷ 150) × `YGGDRASIL_CURVE`(세계수 2.2, Cinis 2.182, Germen 4.289, Radix 4.36, Ramus 10.59, Arbor 5.75, 속도 모형으로 맞춤). 반복 업그레이드 가격 = 기본 × `REPEAT_COST_MULT`^레벨(AD 차원처럼 구매당 배수를 바로 적음, 2026-12-22 "AD처럼": 세계수 353.6, Cinis 73.26, Germen 12.38, Radix 16.73, Ramus 4.009, Arbor 1.847e8 = 예전 AD 성장^(1.5 × 조정값)) + 가격이 1e308을 넘으면 그 뒤 구매마다 배수가 ×`COST_SCALING_STEP`(10)씩 더 커지는 AD 비용 스케일링(`costScalingLog`, 생성기도 10개 묶음마다 같다). 단발 패널 업그레이드는 `ONE_TIME_PRICE_LOG`의 1·2·5 × 10^n 가격(AD 무한·영원 업그레이드처럼 고정 값, 모형에서 설계 몫에 처음 사도록 자원 곡선에 맞춤; 표에 없는 줄만 κ 식). 효과 크기는 바꾸지 않는다. 파괴력 지수 반복(world-2, arbor-5)은 log 가격이 q × 레벨²(`EXPONENT_ROWS`). 가격은 행의 `costLogAt`(log10)로 읽는다(core `upgradeCostLog`). 가지 단계(ramus-9) 위치 0.2 → 0.02. world-33(바퀴 기록 연결)은 바퀴가 1시간을 넘으면 ×1(전에는 1 아래로 내려갔음).
- 넘침 막기: 1번 연산기 생산의 log10이 e9e15 × 파괴력 지수 배율을 넘으면 초과분에 ^0.003(전에는 0.015: 뒤 패널에서 지수가 상한의 1만 배 넘게 새어 나감; AD 모양 소프트캡, `hooks.mjs yggProductionSoftcap`, Effarig 반물질 글리프 자리). 모든 이정표를 채운 상태의 빈 바퀴가 e1e300 대신 유한한 값에서 멈춘다(지수 0.015이던 때 e2.2e25). 잠김이면 그대로(골든 확인).
- 검사: `ygg-core-check.mjs`가 패널 완료 상태 k = 0..5(`tools/ygg-panel-states.mjs`)를 머리 없는 엔진으로 2분 돌려 목표의 ×10 안인지 본다(끝 저장 `sim-jump-game-end.txt`가 `YGG_SAVES` 또는 저장소 옆 `infinite-simulation-escape-saves`에 있어야 함, 없으면 건너뜀). 측정: e9.00e15 / e1.01e17 / e1.06e18 / e5.42e18 / e7.83e19 / e2.82e24.
- 속도 모형: `node tools/ygg-pace-model.mjs [--circuit on|off|both] [--player reference|active|casual] [--from 상태.json] [--states 폴더] [--json]`(엔진 틱 없이 실제 코어 식, 가정은 파일 머리). 바퀴 길이는 화면 없는 엔진에서 잰 표 `tools/ygg-loop-times.json`(플레이어별, 바퀴 단축 업그레이드와 파괴력 지수별). 이 표가 가정값(24시간, 12시간 등)이던 때는 실제 게임이 모형보다 몇 배 빨랐다. 배치 60%는 지수 환산값(0.6 × 배치 상한)을 파괴력 지수에 더하는 모형 공급원(`circuit-layout-model`, 패널 상태 검사도 같음). 멈추면 남은 도전·시련과 목표를 stderr에 적는다(`stuck ...`). `--trace N`, `--knob 이름.키=배율`(data.mjs의 숫자 하나를 불러올 때 곱함), `--sensitivity`(Arbor 손잡이를 ×0.98/×1.02로 돌려 Arbor 일수의 퍼짐을 표로, 10% 넘으면 exit 1). 모형만으로 결론 내지 말 것: 같은 저장 상태에서 엔진을 돌려 맞춰 본다.
- AD 시간 간격 재조정(소유자 결정 2026-12-22). 기준 플레이어 = 하루 16시간 켜 둠, 5초에 한 동작. 모형 일수(Cinis/Germen/Radix/Ramus/Arbor): 기준 5.5/4.5/19.0/25.3/20.8, 합계 75.1. 활발(1초에 한 동작) 56.4일, 가벼움(2시간마다 15분) 104.7일, 회로 없음 85.1일. 엔진 확인(기준): Cinis 5.2, Germen 3.8, Radix 18.0, Arbor 19.2(두 번째 엔딩까지), Ramus는 25일 중 15.5일 구간만. 수단은 모두 AD 것: 오르는 가격, 초당 획득 × 기록 배율(Lai'tela), 소프트캡. 구매나 이정표가 없는 가장 긴 시간(기준): 18/12/24/24/12시간. AD Ra를 실제 식으로 흉내 내면 16~39시간(청크 증가 속도와 구매 방식에 따라 다름).
- 같은 값에서 시작하는 반복 업그레이드는 함께 사고 난 뒤 한 단계 가격만큼 빈 시간이 생긴다. Radix 네 개는 `REPEAT_STAGGER`로 1/4 단계씩 벌려 놓았다(평균 가격은 그대로, 가장 긴 대기 32 → 24시간).
- Arbor 민감도(2026-12-21): 원인은 시련 시작 조건(MD 누적, 위치 0.1~0.9의 log 목표)이 MD가 거의 일정한 속도로 쌓이는 구간에 걸린 것(곡선 2% → 목표 0.4자리 → 일수 ×2). 고침: MD 복리(`data.mjs MD_GROWTH`, AD Replicanti 패턴): 초기화 때 MD 누적 × (10^(속도 × 바퀴 실제 시간) − 1)을 더 받는다, 속도 = 0.02 × (1 + 0.04 × 시련 완료 수) log10/시간(`core.mjs mdInterest`). 실제 시간이라 초기화를 자주 해도 늘지 않는다. MD 식 상수는 `MD_GAIN` 표로 옮김. 곡선 Arbor 5.13 → 7. 결과: 가장 큰 퍼짐 4.6%(곡선), 나머지 2% 아래, 다른 패널 그대로(전에는 곡선 90%, MD 밑 14%).
- 가지 단계와 RU(2026-12-22): RU는 초당 획득이다(core `ruRate`, Lai'tela 모양). 초당 RU = `PRODUCTION_TUNE.ramus` × 100^단계 × max(1, (360초 ÷ 이 단계 최고 바퀴)^2) × 배율. 전에는 기록을 줄인 바퀴에서만 RU가 나와서, 바퀴 길이가 일정해지면 RU가 영원히 0이었다(라이브에서 첫 구매 10,000 RU 앞에 5,022로 멈춤). 단계 바퀴 시간 하한 `stageFloorSeconds(s)` = 25초 × 1.15^s(전 5초 × 1.3^s): 더 빠른 바퀴는 하한으로 센다. 하한보다 짧은 옛 기록도 하한으로 센다(`ruRate`, `record-repair.mjs`). 단계 올리기: 최고 기록 < 60초 또는 ≤ 하한 × 1.1, 그리고 RU `stagePrice` = 1e5 × 1200^s(`RAMUS_STAGE`). 이미 올린 단계에는 값을 받지 않는다. 단계 지수 제한은 `(1 − 0.032)^s`(20단계 ×0.52). 최대 20단계.

## 뿌리 회로 배치 효과 (2026-12-21, `circuit-placement-design.md`)
- 파일: `own-game/ygg/placement-data.mjs`(설계 초안 데이터와 평가기를 옮긴 게임 안 유일한 사본, 순수), `placement-state.mjs`(저장 필드 기본값과 정리), `placement.mjs`(게임 연결: 효과 제공자 `circuit-layout`, ctx, 캐시, 실행 기록, 광폭 전환, 프리셋, 발견, 기록, 힌트·글리치 시점, `openPlacementRules(mode)`), 화면 `YggdrasilCircuit.vue`(겹쳐 보기, 미리보기, 칩 줄, 광폭 알약과 확인 창, 회전 도구, 분석, 글리치) + `YggdrasilPlacement.vue`(프리셋 3칸, 배치 효과 요약, 발견 목록). 검사 `node tools/ygg-placement-check.mjs [--quick]`(공용 `tools/ygg-placement-lib.mjs`: 패널별 고정 회로, 무심한 배치, 시드 풀림 탐색).
- 계산: 효과 제공자는 캐시만 읽는다(18개 고리 이름). `placementTick()`이 회로 틱마다 보드 배열·10초 실행 칸·바퀴 수·광폭·시련·바퀴 절반·배치 버전이 바뀌었을 때만 ctx와 `placementKey`를 만들고, 키가 다르면 평가한다(오프라인도 같은 길, 저장된 배치). 화면이 판을 바꾸면 `layoutChanged()`와 새 블록 "방금 실행함"(`markJustFired`).
- 회로(`circuit.mjs`): 광폭 전용 블록 6종은 자동화에 없고, 회전기만 입력을 받는다(펄스·상승 때 상하좌우 블록 방향을 시계 방향으로, 회로 시계 10초에 1번, `ROTATOR_GAP`). W3: 연결 거리 2(라딕스 옆 4), 순서대로 출력 3(라무스 옆 4). 성공한 실행과 흐름 펄스는 `env.fired`로 실행 기록(10초 칸 60개). 블록에 `facing`(새 블록은 판 가운데, 연결하면 보내는 블록이 받는 쪽, 회전 도구로 정하면 `facingLocked`).
- 결정(2026-12-21): (1) 지수 예산에 "뿌리 회로 배치 (기준 60%)" 줄(EEL 0.063/0.123/0.220/0.316/0.760), 이정표 1 전환 지수를 그만큼 낮춤(`data.mjs CONVERSION_POWERS` 2.71/1.76/1.13/1.21, Arbor 이정표 1 ^5.73; 초안 2.9/1.9/1.3/1.35/7). (2) 업적 줄 21(211 광폭, 212 식은 회로 → 거울 해금, 213 다섯 자물쇠 → YG ×1.1). (3) 광폭 짧은 연결 유지. (4) Pestis 강화: 실행·흐름 블록 주변 8칸 빈 칸은 숨 칸이 못 되고, 실행·흐름 블록이 든 모양은 0점 → 보통 최적 배치가 57~69%(평균 약 65%). (5) W10 정확한 모양을 Radix로, Radix `wildValue` 2.02 → 1.7 → 광폭 Radix 무심한 배치 약 24%, 최적 약 135%. (6) `SOFTCAPS.wild.ceiling` 2 → 1.5(무릎 1.2, 채널 무릎도 ×1.5): 광폭 최적 약 137~139%(유지비 포함), 숙련 약 120% → 약 6일 절약. 공명 완화기 해금은 광폭 최고 130%.
- 계속 구매 재조정(소유자 결정 2026-12-21: AD처럼 자원은 계속 벌고 쓰며, 보유 상한은 CN만, 바퀴당 획득 상한 없음): 모형은 살 수 있으면 바로 산다(모든 패널, 2분 걸음, 최대 720걸음/바퀴) 그리고 AT는 자원별로 가진 양의 10% 안에서 산다. 손잡이는 `data.mjs`의 `PRODUCTION_TUNE`(패널 자원 생산 배율: Cinis 0.16, Germen 0.8, Radix 0.9, Ramus 6e-5(초당), Arbor 0.001; 도움말 식의 "기본" 계수에 반영)와 `PRICE_SHAPE`(가격 위치 = 위치^모양: Cinis 0.67, Germen 2.44, Radix 3.41, Ramus 1.378, Arbor 0.736; `ONE_TIME_PRICE_LOG`에 있는 단발 업그레이드에는 쓰이지 않음). AT 가격은 log10 = log 밑 + κ × 걸음 × n + q × n²(`AT_SCALING` CN 0.0067, GM 0.0036, RX 0.0016, RU 0.00002, MD 0.0007; AD 시간 정리 증가 비용 모양). AT(CN/GM/RX/RU/MD) 패널 끝: Cinis 15/0/0/0/0, Germen 32/33/0/0/0, Radix 40/43/37/0/0, Ramus 57/58/77/90/0, 두 번째 엔딩 81/81/121/97/101(전에는 CN 719로 폭주). `--buys`는 업그레이드별 첫 구매 시점(설계 위치 대 패널 일수 비율) 표. 한 번 달성한 이정표는 저장된 목록으로 유지(`core.mjs milestoneReached`)해서 재조정으로 목표가 올라도 옛 저장이 잃지 않는다. 옛 저장의 구매 레벨·AT 수·열린 패널은 그대로; 앞서간 저장은 다음 레벨과 다음 AT가 비싸게 보일 뿐이다. `--sensitivity-all`(모든 패널 손잡이 ×0.98/×1.02, 5% 넘으면 exit 1): Ramus·Arbor와 생산 배율은 2% 안, Cinis·Germen·Radix의 곡선·가격 성장·모양은 최대 52%(Germen 곡선 ×1.02)로 미해결(원인: 다음 패널 여는 목표의 지수에 일수가 거의 선형으로 걸림, 재조정 전 값도 Germen 16%·Radix 22%). Arbor처럼 복리(AD Replicanti 모양)를 넣는 것이 후보.
- 생산 연쇄(소유자 결정 2026-12-22, AD 반물질 차원 모양): Cinis·Germen·Radix에 생성기 3단(`own-game/ygg/generators.mjs`, 상태 `player.yggdrasil.gens`). 1단이 패널 자원을, 2단이 1단을, 3단이 2단을 만든다. 10개 묶음마다 한 가격, 10개를 채우면 생산 ×`GEN_BONUS`(2)와 가격 ×`GEN_COST_MULT`[패널-단](AD 차원처럼 단마다 기본 가격 `GEN_BASE_COST`와 배수를 바로 적음: Cinis·Germen 4/40/400, Radix 3.482/34.82/348.2), 1e308을 넘으면 AD 비용 스케일링. 1단 출력 = 개수 × `GEN_RATE` × 보너스 × 예전 생산식(CN·GM 비율, RX는 (1 + 지난 초기화 묻은 값)^`GEN_BURIAL_POWER` × RX 배율)이라 기존 업그레이드가 그대로 곱해진다. CN 보유 상한은 고정(AD 복제자 상한처럼, 2026-12-22): 1000 × 10^(`CN_CAP_RAISE.perLevel`(4) × Cinis 'CN 상한 증가' 레벨 + Radix 'CN 상한 확장'·연구 yr-33 각 `CN_CAP_RAISE.flat`(10)) × 이정표·도전·연구·germen-6 배율. 바퀴 수로는 오르지 않는다(예전 ×1.45/바퀴는 Cinis 끝을 바퀴 경계 계단으로 만들었다). 화면의 '다음 상한'은 'CN 상한 증가' 1레벨 뒤 상한. 출력 소프트캡: 초당 출력이 다음 패널 여는 양 × 10^`GEN_SOFTCAP_OFFSET`(3)을 넘으면 넘는 log에 ×`GEN_SOFTCAP_POWER`(0.2)(뒤 패널 YG·지수 폭주 막기). 이그드라실 초기화: 개수는 산 개수로, 산 개수는 유지. 열린 패널에 생성기가 하나도 없으면 1단 하나를 준다(옛 저장도 막히지 않음). Radix는 (b) 연쇄가 RX를 직접 만든다: (a) 로그 환산은 RX가 바퀴 수에 선형이 되어 견고성이 다시 깨지기 때문. 초기화 RX 획득은 없어지고 묻기 값(`core.burialValue`)이 다음 바퀴 1단 배율. 자동 구매는 패널 자동 구매(Germen 12 / Radix 13 / Ramus 13)와 함께 열림. UI는 `YggdrasilGenerators.vue`(ygg-gen-ui 브랜치), API는 generators.mjs 머리. 검사 `node tools/ygg-generator-check.mjs`. 모형은 단계마다 생성기를 최대로 사되 600초 수입 안의 업그레이드가 있으면 모은다(`--save-seconds`).
- "AD처럼" 재조정 결과(2026-12-22, 회로 있음; 바퀴 길이를 가정한 옛 모형의 값이라 일수는 위의 AD 시간 간격 재조정으로 바뀜): Cinis 5.38 / Germen 4.42 / Radix 18.56 / Ramus 25.90 / Arbor 21.22일, 합계 75.5일(2780바퀴), 두 번째 엔딩 YG 누적 2.0e24(목표 1.8e24; 기존 YG 배율 출처만 올림: Germen YG 배율 II ×시간 보너스^0.5 → ^1, Radix YG 배율 III ×(1 + log10(RX + 1) ÷ 5) → 그 세제곱, 세계수 이정표 9 YG ×2 → ×3). 단발 업그레이드 첫 구매(설계 몫 대비): ±30% 밖은 germen-6 0.10/0.18, radix-5 0.05/0.08, radix-6 0.20/0.14뿐(cinis-4 잔해 배율 II 0.09/0.08 = 약 11.6시간). Cinis·Germen·Radix 자원은 패널 동안 몇 자리만 자라서 단발 가격이 1e2~5e2에 몰리고, 구매 시점은 모형의 구매 순서가 정한다(설계 재검토 후보). `--sensitivity-all` 미달: Cinis 속도 손잡이(PRODUCTION_TUNE·GEN_RATE·GEN_BONUS·GEN_BASE_COST·GEN_COST_MULT의 cinis-1, REPEAT_COST_MULT.cinis)가 한쪽으로 약 20%. 원인: Cinis가 약 5바퀴(바퀴당 약 1일)라 Germen이 열리는 바퀴가 하나 밀리며 Cinis와 Germen이 서로 일수를 주고받는다(합은 약 2.7%만 변함). 그 밖에 GEN_BONUS.germen 12.9%, GEN_COST_MULT.germen-1 6.6%, GEN_BONUS.radix 6.2%, YGGDRASIL_CURVE.germen 5.5%; 나머지는 5% 안(CN 상한 고정으로 YGGDRASIL_CURVE.cinis는 28.7% → 2.8%). 단발 가격 맞춤 도구는 모형의 `YGG_TRACE=1`(연쇄 패널 600초 수입 log 기록).
- AT 가격은 `atCost` 고리를 읽는다(`research.mjs atPriceLog10`). 화면 설정 "회로 글리치 효과"는 저장(`circuit.glitch`)에 두고 이그드라실이 열린 뒤에만 보인다(`UtilityPanels.vue`).
- 회로 글리치(분석 힌트와 광폭 앰비언트, 표시만): 평평한 색 사각형은 없앴다. 그림은 CSS뿐(`YggdrasilCircuit.vue` `.yc-board[data-fx]`, `.yc-glitch`): 판의 한 줄에 잡음 선, 색 막대(마젠타·시안·노랑·초록), 주사선, 블록 칩은 `clip-path: inset()` 조각과 `translateX`로 `steps()` 흔들림, 빨강/시안 RGB 분리(`drop-shadow`, 이름 `b[data-text]`의 ::before/::after). 한 번에 1.2초(`FX_MS`), transform·clip-path·opacity·filter만 써서 배치 변화 없음. 분석 힌트는 판을 위에서 아래로 한 줄씩 훑고 RGB 색이 효율(초록 0.66 이상, 노랑 0.33 이상, 분홍 그 밑)을 띤다; 효율 %는 점수 자리에 3초(`BURST_MS`). 글자 흐트러짐은 AD `core/word-shift.js` `randomCrossWords`와 같은 방식(`own-game/ygg/glitch-text.mjs` `crossWords`: 500 ms 시간 + 1.618 i 자리), 기호는 바뀌는 글자 종류를 따른다(한글 → U+AC00 + 무작위 × 11172, 라틴 → Latin-1 같은 대소문자, 숫자 → 숫자, 기호·공백 그대로) → 길이·폭 그대로. 세기는 `burstFrac`(AD wordCycle의 4제곱 곡선을 뒤집어 처음과 끝은 깨끗, 가운데 전부)로 오르내린다. 대상: 블록 이름, 미리보기 숫자, 배치 효과 요약 숫자(`YggdrasilPlacement` `scrambleFrac`); 광폭 단추, 대화상자, 입력칸은 제외(`data-no-glitch`). 움직임 줄이기 = 칩 테두리 색 한 번(`yc-pulse`), 글자 그대로. 설정에서 끄면 글리치 없음(분석 결과는 나옴). 엔딩 탭 이름 전환(`Pelle.transitionText`)은 AD 그대로.
- 배치 숫자(소유자 2026-12-22: 칸마다 늘 뜨던 "+7% / −6%"와 범례 줄은 너무 번잡해서 없앰): '분석' 단추를 누를 때 놓을 블록을 고른 채(놓기)거나 블록을 선택한 채면, 그 블록에 가장 좋은 빈 칸 하나에만 변화 %를 3초 동안 보인다(`YggdrasilCircuit.vue markBestCell`, 이득이 없으면 숫자 없음, 장애물 칸 제외). 글리치 훑기와 기존 분석 힌트는 그대로. 숫자 모양: 1% 이상 정수, 그 밑 소수 한 자리, 초록 글자. 글자 크기는 칸 폭을 따른다(판 `container-type:inline-size`, `100cqw / 칸 수`, 최대 12px). 칸은 `position:relative`(전에는 static이라 점수·아이콘·방향·◆ 표시가 모두 판 모서리에 겹쳐 그려졌다); 모서리 표시는 칸 안 위·아래 두 줄 flex(`.yc-row`)라 서로 겹치지 않고, 아이콘은 9×9에서 1개, 6~7칸에서 2개까지(나머지는 칸 이름표에 그대로).
- 저장: `player.yggdrasil.circuit`에 `fired`, `presets[3]`, `wild { on, pending, loops, best, bestByPanel, locks }`, `codex { pairs, shapes, clues, seen }`, `hint { lastAuto, lastAnalyse }`, `glitch`, 블록 `facing`/`facingLocked`. 옛 저장은 기본값. 광폭 전환은 다음 이그드라실 초기화 때(`applyPlacementReset`, 초기화 훅 "placement"): 기록 갱신, 광폭 바퀴 수, 업적 211/212, 실행 기록 비움.
- 광폭 바닥(2026-12-21): 대충 놓은 배치가 모든 광폭 패널에서 약 20%가 되게, 벌점이 포화한다. W2 전력이 모자란 블록은 0이 아니라 ×0.5(`brownout`, 다른 감소와 곱한 값은 0.3 아래로 안 내려감), W4 유지비는 그 배치 효과의 35%까지(`upkeepShareMax`), 0 아래 채널들의 손해는 합쳐서 −0.05 × 상한에서 포화(`SOFTCAPS.wild.penaltyKnee`, −k(1 − e^(−합/k))). `wildValue` Radix 1.7 → 1.55, Ramus 2.12 → 1.95. 측정(광폭 블록 없이 대충 / 최적): Radix 29% / 137%, Ramus 23% / 139%, Arbor 19% / 139%(전에는 대충 24/18/5%).
- 이야기 단서(2026-12-21): `placement-data.mjs PLACEMENT_CLUES` 14줄(조합 자물쇠 5, 섞인 칸 짝 5, 모양의 모양 4). 수수께끼 문장으로 종류와 모양을 가리키되 블록 이름·결과·자물쇠 이름은 쓰지 않는다. 진행으로 열림(Ramus·Arbor 이정표, 이그드라실 바퀴 수, 광폭 바퀴 수, 광폭 최고 기록) → 그 패널 "이야기 대사"에 붙고(`storyClues`), 펼쳐 읽으면 본 것(`markCluesSeen`, 저장 `codex.seen`). 발견 목록은 "발견 n / 19 · 단서 k / 14", 못 찾은 항목은 단서를 봤으면 "??? · 단서". 단서는 이야기 대사에만 있고 안내 글에는 없다(guide 검사). 옛 자물쇠 `hint` 문구는 지움(힌트 조각은 "단서" 표시만).

## 뿌리 회로 안내 (브랜치 ygg-guide 병합, 2026-12-21)
- 파일: `own-game/ygg/circuit-guide.mjs`(안내 글, 규칙 예시 그림, 시작 배치 3개, 도움말 항목), `YggdrasilCircuitGuide.vue`(회로 머리줄의 "?" 처음 안내 5단계와 "설명" 창의 일반/광폭 탭, 블록 목록 길게 누르기 설명), `help-ko.js`·`h2p.js` 도움말. 검사 `node tools/ygg-guide-check.mjs`(게임 사본 `placement-data.mjs`와 규칙 id·열림·숫자를 맞춤, 숨은 조합 이름이 안내에 없는지).
- 열린 규칙은 `getOpenRules(mode)` 하나가 정하고, 배치 모듈의 `openPlacementRules(mode)`를 부른다("광폭"은 세계수 회로 용량을 산 뒤 지금 패널까지의 광폭 규칙, 광폭이 꺼져 있어도). 평가기의 N9 무늬 두 부분(`N9.ring`, `N9.patternOfPatterns`)은 안내에서 `N9.patterns` 하나로 보인다. W10은 Radix(결정 5).
- 처음 안내의 "배치 효과" 단계는 요약 칸 `[data-placement-summary]`을 비춘다. "예시 불러오기"는 배치 모듈의 `applyLayout`(프리셋 불러오기와 같은 길: 기억 정리, 실행 기록 새로 시작, 방금 실행함 표시)으로 판에 놓는다. 발견 목록은 `circuit.codex.pairs/shapes`와 `circuit.wild.locks`를 읽는다. 저장 `circuit.guideSeen`.
- 광폭 숫자는 측정값(천장 1.5배, 최적 약 137~139%, 대충 놓은 배치 29/23/19%)이다.

## 자동 구매 고침 (브랜치 fix-tick-maxbuy 병합, 2026-12-21, main에 이미 있음)
- 자동 구매에 낱개/최대 구분이 없다: 연산 시계 자동은 늘 최대, 연산기 자동은 늘 10개 단위로 일괄 구매. 모드 토글은 우리 패널과 엔진 자동화 화면 모두에서 없앴고, 예전 저장은 불러올 때 한 번 이 모드로 옮긴다. 연산기 카드의 토글 자리에 "10개 단위 · 일괄 ×N".
- "재점화"와 "연쇄 확장" 빠른 단추는 엔진의 일괄 해금이 적용되면 엔진처럼 한꺼번에 산다.
- 일반 플레이가 바뀌므로 golden 기준값은 이 병합부터 새 값(main과 같은 빌드의 값)이다.
- 누름 지연 고침(d41825f, `core/ui.js`, `own-game/steady.mjs`): 진짜 누름(신뢰된 탭·키) 뒤 400ms 동안은 안정 표시가 거짓 상태(살 수 없음)를 바로 보이고, 누른 처리 직후 화면을 한 번 다시 그린다(아무도 요청하지 않은 변화에는 100ms 새로고침 간격과 800ms 유지가 그대로). 게임 상태는 바뀌지 않아 golden 값은 같다. 이그드라실 세계수 업그레이드를 진짜로 눌렀을 때 회색이 되기까지 약 2ms(누름 시작부터).

## 오프라인 요약 (브랜치 ygg-offline-summary, 2026-12-21)
- 엔진의 "while you were away" 요약(`Modal.awayProgress`, game.js `afterSimulation`)은 우리 셸에 모달 층이 없어 그려지지 않고 큐에 남아 있었다. 이제 `OwnAwayProgress.vue`가 큐에 든 요약을 우리 `<dialog>` 모양으로 그리고, 확인·Esc에서 엔진 큐에서 뺀다. 1분 넘게 비웠을 때 뜬다(엔진은 10분).
- 행 목록은 엔진 그대로 `GameDatabase.awayProgressTypes`(→ `AwayProgressTypes`), 규칙도 엔진 그대로(값이 올랐고, 표시 숫자가 다르고, 옵션이 켜져 있고, 해금된 행만; 1e(1e9) 넘으면 "지수"). 이름·색·단위는 `own-game/away-summary.mjs` `AWAY_LOOK` 한 곳. 문구 "X에서 Y로 증가", 횟수는 "N회에서 M회로 증가". 제목 시간은 `achievement-tiers.mjs timeText`. 행을 누르면 다음부터 숨김(엔진과 같은 옵션).
- 이그드라실 행(`own-game/ygg/away.mjs`, `player.yggdrasil.unlocked`일 때만, 완주 횟수로 열리지 않음): YG, 열린 패널의 CN·GM·RX·RU·MD, AT(보유), 이그드라실 초기화 횟수(`loops`), Armageddon 횟수, 시련 완료 수. 잔해(`remnants`) 행은 엔진식 행으로 추가(Pelle 중).
- Armageddon 횟수: 이그드라실이 열린 동안 보상 있는 Armageddon마다 `player.yggdrasil.extras.stats.armageddons`(extras.mjs). 첫 Armageddon 때 처음 쓰고 불러올 때 있으면 유지하므로, 새 키가 기본값에 없어 예전 저장과 player 해시가 그대로다(bignum-golden 통과).
- 옵션: `player.options.awayProgress`, 저장에 없는 키는 켜짐으로 읽고 바꿀 때만 쓴다. 설정 > 플레이 "오프라인 요약 항목"(접힘)에 해금된 항목만 체크박스로.

## 생산 연쇄 화면 (브랜치 ygg-gen-ui, 2026-12-22)
- Cinis·Germen·Radix 패널 머리 바로 아래 "생산 연쇄"(`YggdrasilGenerators.vue`): 1단이 패널 자원(CN/GM/RX), 2단이 1단, 3단이 2단을 만든다. 줄은 기본 연산 연산 줄과 같은 모양(이름·배율 | 보유량·/초 | 가격과 "N개 · 코드"), 줄이나 단추를 누르면 다음 10개까지(모자라면 1개), 줄 아래 막대가 다음 10개까지, 머리의 "최대"는 `buyMaxAllGenerators`, 자동 구매가 있는 단계만 "자동" 체크. 살 수 있음 표시는 `createSteady`(진짜 누름 뒤 바로 회색, 측정 1 ms). 숫자는 모두 `ygg/format.mjs`. `unlocked`가 false면 칸이 없다.
- API는 `ygg/generators.mjs`(`GENERATOR_PANELS`, `generatorView`, `buyGenerator(panel, tier, "one"|"ten"|"max")`, `buyMaxAllGenerators`, `generatorAutobuyer`, `setGeneratorAutobuyer`). 이 브랜치의 파일은 화면 시험용 가짜 모듈(`// STUB`)이고 병합 때 코어 쪽 모듈로 바뀐다. 자동 구매 값은 null(없음), 참/거짓, `{ unlocked, on }`을 모두 읽는다.
- 도움말 "이그드라실: 생산 연쇄"(`ygg/generator-guide.mjs`, help-ko·h2p에 펼침, 칸의 "?"도 같은 글). 바뀔 수 있는 수치는 넣지 않았다.
- 뿌리 회로 칩 줄: "전력 사용/공급"은 스크롤되는 칩 옆 고정 열(두 줄, 오른쪽 정렬)로 옮겨 360 px에서 넘치지 않는다. 전력 값이 있는 동안 열 자리를 늘 차지하고 보기 전환은 visibility만 바꿔 레이아웃 이동 0.

## 진행 검수 고침 (브랜치 ygg-qa-progress, 2026-12-22)
- 회귀 검사 `tools/ygg-progress-check.mjs`(헤드리스, 저장 불필요): 아래 항목마다 한 줄. 엔진에서 `Pelle.isDoomed`로 바로 막는 효과를 되살리는 항목을 더할 때는 여기에도 한 줄 넣는다.
- 되살아난 효과: 엔진이 `!Pelle.isDoomed`로 막던 곳은 `Achievement(n).canBeApplied`·`Perk.x.canBeApplied`·`Pelle.isDisabled("키")`·`isRevived("종류:번호")`로 묻는다(되살아난 것이 없으면 예전과 같은 답). 업적 95·104·111·126·133·143과 시작 파괴력 업적, 특전 시작값·30·52·100, 초신성 설비 13·22, EX/BP 배율 구매와 자동, EX 자동 생성, 붕괴 업그레이드 3, 인장 칸, 시간 버퍼 저장·방출과 그 화면, Bellum 붕괴 입자.
- 도전·시련 중 기준(e3e15) 아래 초기화는 포기와 같다: 바퀴 수·최고 시간·가지 단계 기록을 남기지 않는다(`core.yggReset`). 회로는 이런 초기화를 하지 않는다(`wire.mjs`).
- 초기화는 시간 붕괴를 끄고(`world-24`로 남던 것), 균열과 함께 사라진 인장 칸의 인장을 뺀다. `world-17`로 은하 생성기가 처음부터 열려 있어도 균열은 희생(`reducedTo < 1`) 전까지 채울 수 있다(`hooks.mjs yggRiftLocked`, 회로의 `setRift`·`switchRift`도 같은 규칙).
- cinis-7(오프라인 CN 100%)은 `generatorTick(패널별 초)`, cinis-8(자동 구매 최소 간격)은 `autobuyer.js reset`이 `autobuyersStartMaxed()`로 적용한다.
- 업적: 192는 `cnCap()`, 195는 바퀴 시간 기록만(`timeRecord`), 197은 `byCircuit`, 202는 초기화 전의 업그레이드 합, 203은 RU 누적.
- 표시: 이그드라실이 열려 있으면 임계 돌파 전에도 "Infinite"로 쓰지 않는다(`notations.js`). JS 숫자 범위를 넘는 패널 값과 업그레이드 효과는 Decimal로 넘긴다(`view.mjs shown`, `data.mjs effectAt`).
- 아주 큰 값(후반 바퀴): `bulkBuyBinarySearch`는 2^53을 넘으면 던지지 않고 거기까지 산다, `maxBuyDimBoosts`는 끝나지 않는 탐색을 멈춘다(예전에는 화면이 멈췄다), 균열은 e9e15를 넘는 EX·BP에서 음수로 차거나 자원을 비우지 않는다. 자원은 숫자로 나타낼 수 있는 만큼 줄어든다(`decimal-range.mjs keepShare`: 가수로, 안 되면 지수로, 그것도 안 되면 그 지수의 1까지).
- 패널 화면: `YggdrasilGenerators.vue`는 `beforeCreate`에서 `steady`를 만든다(전역 믹스인이 `created` 전에 `update`를 부른다). 패널 단추·입력칸은 40 px 이상.
- 기록이나 보유량에 따라 커지는 효과는 기록이 낮아도 ×1 아래로 내려가지 않는다(radix-2, ramus-15, Fames 시련의 MD 밑, arbor-9). 새 업그레이드를 더하면 `ygg-progress-check`가 낮은 기록과 높은 기록에서 모든 업그레이드·시련을 하나씩 켜 보고 확인한다.
- 오프라인 진행 효율은 "그만큼의 시간만 흐른 것"이다. 연쇄의 단이 서로 쌓이므로 받는 양은 온라인의 그 비율과 다르다. 글도 그렇게 쓴다.
- `RegionFirstPanels.vue`·`SealPanels.vue`에 `arm` 메서드가 없어 Omen·Mors·Pestis·Fames 진입 단추와 현실 다시 시작 단추가 아무 일도 하지 않았다(두 번 눌러 확인을 넣은 db11069부터). 번역이 바꿔 놓은 변수 이름(`current상수`, `is충전됨`, `last목표`)도 되돌렸다. 화면이 없는 이름을 부르는지는 `tools/template-names-check.mjs`가 모든 템플릿에서 확인한다(엔진의 node_modules 필요). 화면을 고치면 함께 돌린다.

- 옛 저장의 잘못된 바퀴 기록(`own-game/ygg/record-repair.mjs`, 불러올 때 한 번, `player.yggdrasil.loopRecordsChecked`): d4f7559까지는 기준 아래 포기도 바퀴로 기록해, 3초 포기 뒤에는 그 단계의 RU가 영원히 0이었다. 보상 있는 바퀴는 YG가 늘 1 이상이라 최근 10바퀴에서 YG 0인 줄이 포기다. 포기 줄과 시간이 같거나 모든 바퀴가 목록에 있는데, 보상 있는 바퀴 중 그 시간에 닿은 것이 없으면 잘못된 기록이다. 목록의 가장 빠른 보상 바퀴로 바꾸고, 없으면 기록 없음으로 둔다. 목록에서 밀려나 구별할 수 없으면 최고 바퀴 시간은 그대로 두고, RU를 한 번도 받지 않은 0단계 기록만 목록의 가장 빠른 바퀴로 늘린다(더 느린 기록은 RU를 더 줄 뿐이다). 업적 195의 횟수는 모든 바퀴가 목록에 있을 때만 다시 세고, 얻은 업적은 그대로 둔다.

## 뿌리 회로·연구 점검 (2026-12-22)
- 검사 추가: `node tools/ygg-circuit-live-check.mjs`(진짜 엔진, 저장 폴더는 `YGG_SAVES`). 최고 기록 블록 위치, 앱 다시 켜기와 오프라인 시간, 오프라인 칸 수와 초기화 한도, 균열 바꾸기, 분석 칸 숫자 = 실제 변화. `ygg-circuit-check.mjs`의 가짜 환경으로는 잡히지 않던 것들이다.
- 자리 비움은 두 가지다: 불러오기(`markCircuitLoad`)와, 불러오기 없이 돌아온 것(뒤로 보낸 앱을 엔진이 오프라인으로 계산, `beginAbsence`/`endAbsence`). 칸 수·초기화 한도·"앱 다시 켰을 때"는 자리 비움마다 새로 센다. 그 신호가 켜진 단계에서 저장된 판이면 한 단계 꺼졌다가 켜진다(`reopenFrom`): 그러지 않으면 참에서 참이라 새 신호가 없다.
- `env.act`가 `HELD`를 돌려주면 블록은 신호 하나를 들고 있다가 다음 평가 때 다시 시도한다(오프라인 초기화 한도). 버리면 값이 계속 참이라 회로가 멈춘다.
- 입력의 이전 값(`memory.last`)은 연결별("보낸 블록:출력")로 둔다. 순서로 두면 입력을 더할 때 헛신호가 난다.
- `riftOrder`는 균열 단추를 누를 때 바로 적고(`hooks.mjs yggRiftToggled`, 회로가 잠겨 있어도), 틱마다 실제로 켜진 균열과 맞춘다(`syncRiftOrder`). 고른 균열을 켤 수 없으면 켜져 있던 균열을 끄지 않는다.
- 분석 칸 숫자(`previewForSteps`, `movePreviewSteps`)는 화면이 실제로 만들 판으로 계산한다: 새 블록은 가운데를 보고 방금 실행한 것으로, 옮기는 블록은 id·연결·방향 그대로. 분석 계산은 조각으로 나누고, 한 조각은 방금 기다린 시간만큼(16~100ms) 일한다. 느린 휴대폰에서는 조각 사이에 게임 틱이 끼어 짧은 조각이 일보다 기다림이 길었다.
- 판 화면: 칩 위에 표시 줄(`--mark`)을 따로 두어 점수·방향·표시가 이름을 가리지 않는다. 표시의 뜻은 블록을 고르면 상자 두 번째 줄에 나온다. 신호가 가지 않는 연결은 흐린 점선.
- 메뉴 이름은 굵기 700. 900이면 Windows 대체 글꼴에 결합 문자가 없어 엔딩의 섞인 이름이 네모로 나온다.
- 증폭 값은 `circuit.mjs amplifyValues` 한 곳에서 나온다. yr-46의 +10%는 반올림 전 값에 곱한다: 실행 주기는 소수(2.73칸마다)로 돌고, 반복은 남은 소수를 다음 신호로 넘기고, 거리와 출력 개수만 가까운 정수로 맞춘다(5.5 → 6, 6.6 → 7). 화면 숫자는 `amplifyText`.
- 개수 설정(이정표 번호, 은하 생성기 단계, 반복 횟수)은 `whole` 매개변수로 정수만 받는다. 옛 저장과 가져온 배치는 `wholeSettings`가 반올림한다.
- "조건이 될 때까지 기다리기"의 신호는 펄스를 보내는 입력이다(위치와 무관). 둘 다 펄스이거나 둘 다 아니면 왼쪽 입력.
- 광폭 규칙 17개: `node tools/ygg-wild-rules-check.mjs`가 규칙마다 가장 작은 판을 진짜 엔진에서 재고 글의 숫자, 엔진 값, 요약 글자와 비교한다. 17개 모두 글과 맞는다. 소유자 결정(2026-12-22): 균형은 그대로 두고 글을 고쳤다(W4 광폭 블록 6개까지 −11.4%, W6 감소는 ×0.3에서 멈춤, W13 점수는 연결 5개까지 · 대각선 열은 양옆에도, yr-46은 광폭 W3의 고정 값에 효과 없음).
- 오프라인 계산 창: `OwnOfflineProgress.vue`가 엔진의 진행 창(`ModalProgressBar.vue`, `simulateTime`이 채우는 `modal.progressBar`)을 어느 화면에서나 그린다. 계산 횟수, 남은 시간, "빠르게", "건너뛰기"는 엔진 것 그대로다. 계산 중에는 저장하지 않으므로 중간에 새로고침하면 처음부터 다시 한 번 계산한다. 검사는 `tools/ygg-offline-check.mjs`.
- 오프라인 속도: 한 틱에 수백 번 묻는 곳(`isReviewLane`, `revivedMechanic`, 연구 효과)은 문자열이나 주소를 새로 만들지 않는다. `bulkBuyBinarySearch`는 살 수 있는 마지막 단계를 먼저 물어 53단계 탐색을 건너뛴다. 이런 곳을 고치면 같은 저장을 옛 소스와 새 소스로 돌려 `player` 전체가 같은지 본다.
- 오프라인 요약(`away-summary.mjs`)의 "로/으로"는 숫자의 마지막 자리로 고른다(0·3·6은 "으로").
- 고친 광폭 규칙: 조합 자물쇠 3(첫 칸이 0,0이 아닌 배열을 못 찾음), W3 라무스 옆 순서대로 출력 4개(배치 점수는 3개만 셈), W13 "뒤로" 변이에서 열이 사라짐, W1 냉각기가 바로 옆이면 3을 식힘(글은 2).
