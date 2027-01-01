# He-Man Explore · 3D 위성 트랙 탐색

`https://heman-hiker.github.io/He-Man/explore/`

히맨의 러닝·트레일 코스를 **3D 실사 위성 지형** 위에서 자유롭게 돌려 보고, 원하는 구간을 **고정 카메라 영상(WebM)** 으로 저장하는 정적 웹 페이지입니다. 서버·API 키 없이 브라우저에서만 동작합니다.

## 기능

- **3D 지도**: MapLibre GL JS v5 + Esri World Imagery(실사 위성) / Esri World Topographic Map(지형지도) + AWS Open Data Terrarium DEM(지형 과장 1.0x~3.0x)
- **코스 내장 7개**: `UTNP 9PEAKS 2026`(Garmin FIT 실측 123.5 km · +9,011 m · 37:41:45, CP 11개·9봉 좌표) 외 2026 히어로 활동 6개
- **내 파일 열기**: GPX / FIT 드래그 앤 드롭 또는 버튼(브라우저 로컬 파싱, 서버 전송 없음)
- **Layers**: 기본(오렌지) · Grade(경사도 %) · Velocity(속도/페이스) 컬러맵 + 범례, 지형 과장, CP·정상 핀 토글
- **고도 프로파일 스크러버**: 드래그하면 지도 위 마커·HUD(거리·고도·시간·경사도·페이스) 실시간 갱신, `따라가기` 토글
- **구간 영상 제작(CLIP)**: 시작~끝 km 듀얼 슬라이더·숫자 입력·CP 선택·CP 구간 프리셋, 구간 밖 트랙 `선명/흐림/숨김`, `구간 재생`(5/10/15/20/30초, 미리보기 반복), **현재 카메라 각도 고정** 상태에서 트림 라인·마커만 이동, `영상 녹화 저장`(MapLibre 캔버스 + `captureStream` + `MediaRecorder`, HUD·고도바 포함 옵션)

## 데이터

- `data/courses.js` — `work/explore-build/build_courses.py`가 생성
  - UTNP 9PEAKS 2026: `work/utnp-relive-2026/data/track.npz`(FIT 20 m 리샘플, 실측 경과시간) + `work/mini-apps/map-relive-studio/data.js`의 CP/9봉 웨이포인트
  - 나머지 6개: `work/mini-apps/map-relive-studio/data.js`의 Garmin 트랙(점별 시간 없음 → Velocity는 경사 기반 추정으로 표시)
- 타일: Esri World Imagery / World Topographic Map, Mapzen·AWS Terrain Tiles(출처 표기는 지도 우하단에 자동 표시)

## 파일

- `index.html` · `style.css` · `app.js` · `data/courses.js`
