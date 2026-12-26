# 역전곡

신발을 새로 살까 하는 저녁, AI에게 추천을 물었는데 지난주와 다른 이름이 나왔을 때 여는 리듬게임입니다. 지금은 매주 순위표를 따로 열어 비교해야 무엇이 바뀌었는지 압니다. 역전곡은 8주 기록을 1분짜리 곡으로 만들어, **순위가 뒤집힌 순간에 연주하던 줄이 서로 자리를 바꿉니다.** 치고 나면 가장 많이 엎치락뒤치락한 두 이름과 그 기록이 나오고, 이어서 곡별 기록과 GenRank.com의 원래 답변까지 볼 수 있습니다.

| 연주 | 결과 | 곡별 기록 |
|---|---|---|
| ![연주 화면](docs/screens/play.png) | ![결과 화면](docs/screens/result.png) | ![기록 화면](docs/screens/record.png) |

**바로 하기: https://yu11099.github.io/yeokjeongok/** (휴대폰, 컴퓨터)

`data/songs.json`은 GenRank.com API v2에서 받은 실제 순위이고, 매주 월요일 자동으로 갱신됩니다. 측정 주와 방법론 버전이 파일에 함께 들어 있습니다.

## 데이터가 게임 규칙이 되는 방법

| GenRank.com API v2 | 게임에서 하는 일 | 코드 |
|---|---|---|
| `GET /categories/{key}/history` 의 `rank` | 줄의 자리와 음 높이. 순위가 엇갈리면 줄이 교차하고 화살표 타일(3배)이 나온다 | `js/chart.js` `overtakes`, `laneAt` |
| 같은 응답의 `score` | 한 주의 타일을 점수 비중대로 나눠 받는다. 점수가 높은 브랜드일수록 타일이 많다 | `js/chart.js` `buildChart` |
| `GET /categories/{key}/questions` | 곡별 페이지에서 순위가 나온 실제 질문으로 연결한다 | `scripts/build.mjs` |
| `GET /categories/{key}/matrix` 의 `mentions / trials` | 마지막 여섯 마디. AI 한 곳이 한 마디씩 맡아 많이 언급한 브랜드를 많이 친다 | `js/chart.js` `buildChart` |

## 순위표에 없는 사실

`js/facts.js`가 8주 기록에서 찾아 근거 숫자와 함께 보여 줍니다. 결과 화면과 곡별 페이지에 나옵니다.

- 앞뒤가 가장 많이 바뀐 두 이름과 두 이름의 8주 순위
- AI마다 언급 비율이 가장 크게 갈린 이름과 그 횟수
- 한 주 만에 가장 많이 오른 이름, 8주 동안 가장 덜 흔들린 이름

## 따로 열리는 주소

`scripts/build.mjs`가 데이터를 받을 때마다 정적 HTML로 만듭니다. 자바스크립트 없이도 내용이 보이고, 페이지마다 제목, 설명, 공유 그림, GenRank.com의 카테고리, 이름, 질문 링크가 있습니다.

- 곡: `/s/{category}/`, 이름: `/s/{category}/{name}/`, `sitemap.xml`
- 도전장: `/?beat=점수#{category}` 친구 점수를 첫 화면에 띄운다

## 게임 규칙

- 다섯 단계로 어려워진다(두 주마다, 마지막은 AI 마디). 단계가 오르면 속도와 타일 수가 한 번에 오르고, 타일 점수도 1배에서 5배까지 커진다. `js/chart.js`의 `LEVELS`
- 별 타일 5개를 모으면 두 마디 동안 보너스 타임. 줄을 가리지 않고 점수 2배, 빈 곳을 두드려도 20점 (`js/score.js`)
- 목숨 5개. 타일이 없는 줄을 누르거나 타일을 놓치면 하나를 잃고, 보너스 타임을 열면 하나 돌아온다
- 타일을 놓치면 콤보가 끊기고 점수가 50 × 단계만큼 깎인다
- 휴대폰은 터치, 컴퓨터는 D F J K와 클릭. 컴퓨터에서는 버튼에 키가 표시되고 설정에서 바꿀 수 있다 (`js/keys.js`)
- 10, 25, 50콤보에 점수가 2, 3, 4배. 난이도, 별, 목숨, 콤보는 게임 규칙이며 GenRank.com의 수치가 아니다

순위와 점수는 고치지 않고 그대로 옮깁니다. 한 곡에는 상위 10개 중 8주 동안 순서가 가장 많이 바뀐 네 브랜드가 나오므로 카테고리 전체를 대표하지 않습니다. 같은 상품으로 보이는 이름은 하나만 쓰고, 유통사나 회사 이름은 `scripts/categories.json`의 `skip`으로 뺍니다. `/runs`가 `completed`인 주만 씁니다. 8주 안에 방법론이 4.x에서 7.x로 바뀌었지만 API 문서(2.9.4)는 두 버전을 비교할 수 있다고 설명합니다. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다.

## 실행

```bash
npm start          # http://localhost:8000
npm test           # 악보 규칙, API 장애 상황 테스트
GENRANK_API_KEY=발급받은_키 npm run data   # 실제 데이터 받기
```

게임은 설치할 패키지가 없습니다. 공유 그림을 다시 만들 때만 `npm install --no-save @resvg/resvg-js` 뒤에 `node scripts/build.mjs --og`를 실행합니다. 키는 환경 변수와 GitHub Actions Secret에서만 읽고 화면으로 나가지 않습니다.

## 호출 한도와 장애

- 화면은 API를 부르지 않고 저장된 `data/songs.json`만 읽습니다. 갱신은 주 1회, 25회 안팎 호출합니다(재시도 제외).
- 429, 503은 `Retry-After`만큼 기다려 두 번 더 묻습니다. 그래도 안 되거나 응답이 비면 지난 데이터를 유지합니다.
- 데이터가 오래되면 화면에 알립니다. 불러오기에 실패하면 다시 시도하는 버튼이 나옵니다.

## 만든 방법

- 코드, 테스트, 문서, 시연 영상 편집: Claude (Claude Opus 5.6). 난이도, 벌칙, 보너스, 화면 구성은 참가자가 직접 해 보며 정했다. 자세한 범위는 `docs/design-notes.md`
- 소리: 음원 없이 Web Audio API로 합성
- 글꼴: Gasoek One(OFL, `fonts/OFL.txt`), IBM Plex Sans KR(OFL)

출처: GenRank.com
