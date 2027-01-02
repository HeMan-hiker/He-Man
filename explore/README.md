# He-Man Explore · 3D 위성 트랙 탐색

`https://heman-hiker.github.io/He-Man/explore/`

히맨의 러닝·트레일 코스를 **3D 실사 위성 지형** 위에서 자유롭게 돌려 보고, 원하는 구간을 **고정 카메라 영상(WebM)** 으로 저장하는 정적 웹 페이지입니다. 서버·API 키 없이 브라우저에서만 동작합니다.

## 기능

- **3D 지도**: MapLibre GL JS v5 + Esri World Imagery(실사 위성) / Esri World Topographic Map(지형지도) + AWS Open Data Terrarium DEM(기본 과장 2.2x · 1.0x~4.0x)
- **3D 입체감**: 기본 피치 60°, hillshade 음영 강화, Layers의 `2D 평면 / 3D 입체` 원클릭 시점 토글
- **상시 재생 바**: 지도 아래(고도 프로파일 위)에 항상 보이는 `▶/■` 버튼 + 구간 타임라인(드래그 스크럽) + `시작 → 끝 km` + `구간 설정` 토글 — 모바일에서 `구간 재생`·`영상 녹화 저장`을 누르면 구간 설정 시트가 자동으로 접힘
- **바깥 탭 닫기**: Layers 패널·모바일 구간 설정 시트·색상 팔레트는 바깥(지도 등)을 짧게 탭하면 자동으로 닫힘(패널 내부 조작·재생 바·고도 프로파일 스크럽은 영향 없음)
- **트림 라인 스타일 (v1.2)**: `트림 라인` 굵기 슬라이더(2.0~16.0 px, 0.5 단위) + 색상 칩 → **색상 팔레트 팝오버**(프리셋 10색 + 자유 색상 `<input type="color">`). 선택한 색은 트림 라인·진행 비드·글로우·케이싱에 반영, `localStorage` 저장
- **미도달 구간 숨김 (v1.2)**: ON이면 도달한 지점까지만 깔끔히 표시(잔여 경로·케이싱·글로우 전부 숨김), OFF면 기존처럼 전체 경로가 옅게 깔리고 도달 구간만 밝게. `localStorage` 저장
- **카메라 키프레임 (v1.3)**: 구글 어스 스튜디오식 카메라 연출 — 지도를 원하는 3D 각도(중심·줌·피치·방위)로 움직인 뒤 타임라인 위치에서 `◆ + 키프레임`으로 저장. 재생 바 트랙 위 `◆` 핀을 탭하면 그 시점으로 이동하며 카메라 즉시 복원, 칩 목록에서 `⟳`(현재 카메라로 덮어쓰기)·`✕`(삭제)·`전체 지우기`(두 번 누르기). 모드 `고정 각도` ↔ `키프레임 연출`(키프레임 2개 이상이면 재생·녹화 때 자동 보간), 이징 `부드럽게(Ease In-Out)`/`선형`, bearing·경도는 최단 회전(±180° wrap) 보간. 코스별 `localStorage`(`heman_explore_kf_<courseId>`) 자동 저장
- **부드러운 녹화 (v1.2)**: `captureStream(0)` + `track.requestFrame()` 수동 프레임을 지도 `render` 완료 직후에 전송, 고정 30fps 프레임 타임라인(렌더가 느리면 중복 대신 프레임 건너뛰기), 예열 렌더 후 시작, 녹화 중 해상도 상한 1920px, 정적 오버레이 캐시 — 키프레임 연출 모드에서도 같은 30fps 타임라인 위에서 카메라가 보간 이동
- **코스 내장 7개**: `UTNP 9PEAKS 2026`(Garmin FIT 실측 123.5 km · +9,011 m · 37:41:45, CP 11개·9봉 좌표) 외 2026 히어로 활동 6개
- **내 파일 열기**: GPX / FIT 드래그 앤 드롭 또는 버튼(브라우저 로컬 파싱, 서버 전송 없음)
- **Layers**: 기본(오렌지) · Grade(경사도 %) · Velocity(속도/페이스) 컬러맵 + 범례, 베이스맵, 2D/3D 시점, 지형 과장(1.0~4.0x), CP·정상 핀 토글
- **고도 프로파일 스크러버**: 드래그하면 지도 위 마커·HUD(거리·고도·시간·경사도·페이스) 실시간 갱신, `따라가기` 토글
- **구간 영상 제작(CLIP)**: 시작~끝 km 듀얼 슬라이더·숫자 입력·CP 선택·CP 구간 프리셋, 구간 밖 트랙 `선명/흐림/숨김`, `구간 재생`(5/10/15/20/30초, 미리보기 반복), `고정 각도`(현재 카메라 유지) 또는 `키프레임 연출`(카메라 보간 이동) 상태에서 트림 라인·마커 이동, `영상 녹화 저장`(MapLibre 캔버스 + `captureStream` + `MediaRecorder`, HUD·고도바 포함 옵션)

## 데이터

- `data/courses.js` — `work/explore-build/build_courses.py`가 생성
  - UTNP 9PEAKS 2026: `work/utnp-relive-2026/data/track.npz`(FIT 20 m 리샘플, 실측 경과시간) + `work/mini-apps/map-relive-studio/data.js`의 CP/9봉 웨이포인트
  - 나머지 6개: `work/mini-apps/map-relive-studio/data.js`의 Garmin 트랙(점별 시간 없음 → Velocity는 경사 기반 추정으로 표시)
- 타일: Esri World Imagery / World Topographic Map, Mapzen·AWS Terrain Tiles(출처 표기는 지도 우하단에 자동 표시)

## 파일

- `index.html` · `style.css` · `app.js` · `data/courses.js`
