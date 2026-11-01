# 김치 주식회사

김치 회사를 세워 세계의 식탁을 차지하는 경영 전략 게임이에요. 회사 이름만 짓고 배추김치 하나로 시작해요. 정보원을 보내 시장 보고서를 받고, 연구소에서 새 김치를 개발해 나라마다 맞는 김치를 보내고, 현지 법인과 공장을 세우며 주가를 관리해요. 인류 전부를 단골로 만들면 이겨요. React, TypeScript, PixiJS로 만들었어요. 전염병 주식회사 장르의 틀을 빌린 비공식 개인 작업물이고, 이름과 그림과 글은 새로 만들었어요.

```bash
npm install
npm run dev      # http://localhost:5660
npm run check    # 타입 검사, 테스트, 프로덕션 빌드
npm run balance  # 회사를 운영하는 봇과 업그레이드만 사는 봇의 승률 비교
```

## 조작

마우스 휠로 확대, 끌어서 이동. 나라를 누르면 시장 카드가 열려요. 지도 핀을 누르면 자금을 얻어요. 오른쪽 위 주가를 누르면 주식 화면이 열려요.
`스페이스` 일시정지, `1` `2` `3` 속도, `E` 김치 개량, `W` 세계 시장, `Esc` 닫기.

## 구조

- `src/sim`: 시뮬레이션. 하루 단위, 결정론적이라 저장한 판이 그대로 재현돼요. 수치는 전부 `constants.ts`에 있어요. `market.ts`는 정보원, 적합도, 수출, 연구소, 공장, 현지 법인이고 `company.ts`는 본사 주식과 결재 서류예요.
- `src/data`: 나라별 입맛(`markets.ts`), 김치, 개량, 뉴스. `world.generated.json`은 자동 생성이에요.
- `src/render`: PixiJS 지도. 고객과 단골 표현은 `mapShader.ts`의 프래그먼트 셰이더 하나로 처리해요.
- `src/ui`: React 화면과 HUD.
- `src/audio`: 파일 없이 합성하는 효과음과 음악.
- `tools/bake-world.ts`: 공개 자료로 지도와 국가 데이터를 구워요 (`npm run bake`).
- `tools/prepare-images.ts`: `assets-src/`의 이미지를 `public/`으로 변환해요 (`npm run images`).
- `docs/design.md`: 설계. `docs/조사.md`: 실제 김치 회사 조사와 게임 규칙의 연결, 출처.

## 자료 출처

- 위성 사진, 구름, 야간 불빛: NASA Visible Earth (퍼블릭 도메인)
- 국경: Natural Earth 1:50m, world-atlas 패키지 (퍼블릭 도메인)
- 인구, 소득, 도시화, 항공, 항만, 강수량: World Bank Open Data (CC BY 4.0)
- 공항 위치: OurAirports (퍼블릭 도메인)
- 글꼴: IBM Plex Sans KR, Black Han Sans, Noto Serif KR (OFL)
- 그림: Codex 이미지 생성
