# 무한 시뮬레이션 탈출

모바일판 v13의 게임에 설치 및 오프라인 플레이 기능을 추가한 버전입니다. [GitHub Pages에서 플레이](https://kthlovemyself44-sudo.github.io/infinite-simulation-escape/)

게임을 한 번 온라인으로 열어 두면 오프라인 플레이에 필요한 파일이 저장됩니다. 게임 헤더의 **앱 설치** 버튼에서 설치하거나, iPhone과 iPad의 Safari에서 **공유 → 홈 화면에 추가**를 선택할 수 있습니다. 진행은 브라우저와 사이트 주소별로 저장됩니다.

## 저장소 구성

- `source.patch`는 기준 엔진에 적용할 모바일판과 PWA 변경분입니다.
- `docs/`는 GitHub Pages가 게시하는 정적 웹 빌드입니다.
- `build-pages.cjs`는 엔진을 다시 빌드한 뒤 Pages 파일을 복사합니다.
- `CLAUDE.md`에는 소스 복원, 빌드, 검증 절차가 있습니다.

엔진 라이선스는 `LICENSE`와 `docs/LICENSE.txt`에서 확인할 수 있습니다.
