# 역전곡

쉬는 시간 1분, "요즘 AI가 뭘 추천하는지" 궁금하지만 순위표를 8주치나 넘겨 보기는 싫은 사람을 위한 리듬게임입니다. 순위표에서는 한 주의 결과만 보이지만, 여기서는 **순위가 뒤집힌 순간에 연주하던 줄이 서로 자리를 바꿉니다.** 한 곡을 치고 나면 언제 누가 누구를 앞질렀는지 손이 기억합니다.

> 현재 저장소의 `data/songs.json`은 연습용 가상 데이터입니다. API 키를 연결해 아래 명령을 한 번 실행하면 GenRank.com 데이터로 바뀝니다.

## 데이터가 게임 규칙이 되는 방법

| GenRank.com API v2 | 게임에서 하는 일 | 코드 |
|---|---|---|
| `GET /categories/{key}/history` 의 `rank` | 줄의 자리와 음 높이. 순위가 엇갈리면 줄이 교차하고 화살표 타일(3배)이 나온다 | `js/chart.js` `overtakes`, `laneAt` |
| 같은 응답의 `score` | 한 주의 타일을 점수 비중대로 나눠 받는다. 점수가 높은 브랜드일수록 타일이 많다 | `js/chart.js` `buildChart` |
| `GET /categories/{key}/matrix` 의 `mentions / trials` | 마지막 여섯 마디. AI 한 곳이 한 마디씩 맡아 많이 언급한 브랜드를 많이 친다 | `js/chart.js` `buildChart` |

## 게임 규칙

- 뒤로 갈수록 타일이 많아지고 빨리 떨어지며, 반주에 악기가 늘어난다. 난이도 곡선은 `js/chart.js`의 `LEVELS`
- 별 타일 4개를 모으면 두 마디 동안 보너스 타임. 줄을 가리지 않고 점수 2배, 빈 곳을 두드려도 20점 (`js/score.js`)
- 10, 25, 50콤보에 점수가 2, 3, 4배. 난이도, 별, 콤보는 게임 규칙이며 GenRank.com의 수치가 아니다

순위와 점수는 고치지 않고 그대로 옮깁니다. 한 곡에는 상위 10개 중 8주 동안 순서가 가장 많이 바뀐 네 브랜드가 나오므로 카테고리 전체를 대표하지 않습니다. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다.

## 실행

```bash
npm start          # http://localhost:8000
npm test           # 악보 규칙, API 장애 상황 테스트
GENRANK_API_KEY=발급받은_키 npm run data   # 실제 데이터 받기
```

설치할 패키지는 없습니다. 키는 환경 변수와 GitHub Actions Secret에서만 읽고 화면으로 나가지 않습니다.

## 호출 한도와 장애

- 화면은 API를 부르지 않고 저장된 `data/songs.json`만 읽습니다. 갱신은 주 1회, 최대 18회 정도 호출합니다(재시도 제외).
- 429, 503은 `Retry-After`만큼 기다려 두 번 더 묻습니다. 그래도 안 되거나 응답이 비면 지난 데이터를 유지합니다.
- 데이터가 오래되면 화면에 알립니다. 불러오기에 실패하면 다시 시도하는 버튼이 나옵니다.

## 만든 방법

- 게임 규칙 설계와 코드 초안: Claude (Claude Opus 5.6). 자세한 범위는 `docs/design-notes.md`
- 소리: 음원 없이 Web Audio API로 합성
- 글꼴: Gasoek One(OFL, `fonts/OFL.txt`), IBM Plex Sans KR(OFL)

출처: GenRank.com
