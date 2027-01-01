# HE-MAN WRAPPED 2026

히맨 님의 2026 가민 기록(2026-12-31 싱크 기준)으로 만드는 **8장 인스타 Wrapped 캐러셀 · 스토리 이미지 생성기**.
매트릭스 그린 에디토리얼 테마 · 4:5(1080×1350) / 9:16(1080×1920) · PNG 1장 및 8장 ZIP 저장.

- 라이브: https://heman-hiker.github.io/He-Man/wrapped/
- 파일
  - `index.html` — UI (비율 · 테마 · 문구 · 슬라이드 내비 · 저장 버튼)
  - `app.js` — Canvas 2D 렌더러 8장 + PNG/ZIP 내보내기 (외부 라이브러리 없음, 내장 ZIP writer)
  - `wrapped-data.json` — 단일 데이터 소스 (가민 대시보드에서 추출)
  - `build_data.py` — `../garmin/index.html`(RAW·PULL)과 `../garmin/widget-summary.json`에서 데이터 재생성
  - `verify.py` — 숫자 불변식·히트맵 일수·팔레트(오렌지 0) 검증
  - `fonts/` — Pretendard Variable(한글) · JetBrains Mono(숫자)

## 풀업 데이터 기준 (2026-12-29 확정)
- 2010-08-29 ~ 2026-11-30: 히맨 님 엑셀 `PULL UP 정규화` WEIGHT_DATA 시트(`PULL UP` 13,773세트, PUSH UP/RING DIP 제외) — 하루 한 건(기록일)
- 2026-12-01 ~ 12-28: 가민 커넥트 기록 7건 · 6일 (12-10 PULL UP PYRAMID 15 + SEATED ROW 60회, 마지막 풀업 2026-12-28)
- 합계 758일 · 13,915세트 · 118,627회 (활동 759건) / 2026년 66일 · 1,576세트 · 12,333회 (활동 67건) / 12월 6일 · 142세트 · 1,111회 / 누적 10만 돌파 2025-07-15
- `pullCurve`는 2010-08 ~ 2026-12 197개월(빠진 달 0) 누적 곡선, 06장에 출처 문구 `meta.pullSource` 표시

## 데이터 다시 뽑기

```bash
python3 build_data.py   # ../garmin/index.html → wrapped-data.json
python3 verify.py       # ALL PASS 확인 후 커밋
```

## 테마
- `매트릭스 에디토리얼 (기본)` — 01·03·05·08 옵시디언 `#050805`, 02·04·07 페일민트 `#EEF5F0`, 06 풀블리드 `#00FF41`
- `올 다크 (터미널)` — 8장 전부 `#050805` + `#00FF41`
- `라이트 (모노 그린)` — 8장 전부 `#F2F7F3` + `#0A140D` + `#008F2B`
