# 능선 컵 경기장 · 홀드 각도 적용

경기장 ID는 `ridge-cup`이다. ㄱ자형 경기장의 벽 세 면과 교차하는 다섯 코스, 기존 시작 및 양손 완등 구조를 사용한다. 각 홀드의 `회전_도`는 벽을 정면에서 봤을 때의 기울기다. 양수는 오른쪽 끝이 올라가고 음수는 반대로 기운다. 각도는 전면·좌측·우측 면의 기존 바깥 방향을 기준으로 따로 계산한다.

`arena.wall.json`의 손홀드, 발판, 코스 밖 홀드, 볼륨이 각도 값을 가진다. 각도를 빠뜨리면 기존 가로 설치로 읽는다. 넓은 시작/완등 홀드는 양손을 받치도록 수평을 유지했다. 진행 홀드에는 좌우 대각선, 옆으로 당기는 방향, 가파른 방향을 섞었다. 작은 발판은 손홀드보다 완만하게 기울여서 발 위치와 발바닥 자세가 표면을 따라가게 한다.

## 실행과 적용

`Climb_Ridge_Cup_Angled.html`을 브라우저에서 연다. 왼쪽 아래 코스를 선택하고 기존 조작으로 플레이한다. 원본 0.17.15에서 새로 빌드할 때 ZIP을 풀고 이 폴더에서 실행한다.

```sh
node apply-arena.mjs /path/to/climb3d_mocap_p3d-0.17.15.html Climb_Ridge_Cup_Angled.html --preview
```

`--preview`를 생략하면 기존 카드 메뉴에서 경기장을 연다. 이미 `ridge-cup`을 추가한 HTML은 그 이전의 원본으로 생성하거나 최신 작업 소스에서 직접 교체한다.

## Claude의 최신 엔진에 붙일 부분

1. `walls["ridge-cup"]`에 `arena.wall.json`, 경기장 카드 등록에 `arena.card.json`을 넣는다. 이미 다른 경기장 버전을 적용했다면 같은 ID를 교체한다.
2. 경기장 월드 생성 직후 `applyArenaContacts(world, data, faceStepOffset)`을 실행한다. 발판 크기를 적용한 뒤 각 홀드의 회전을 계산한다. 일반 벽에 이 함수를 적용하지 않는다. 기존 `min/max`는 넓은 후보 검사용 외접 상자다. `arenaRotation`의 로컬 축과 반치수가 회전한 접촉체를 정의한다.
3. `arena-art.mjs`의 `makeArenaHold(THREE, box, style, materials)`는 같은 원점과 각도로 몰드 외형을 회전한다. 장식과 방 구조에는 `addArenaArt`를 사용한다. 코스 메뉴는 `arena-menu.mjs`를 연결하고 기존 카메라의 `course.arenaCameraYaw`를 적용한다.
4. `apply-arena.mjs`의 패치 블록을 기준으로 원본 엔진에 해당하는 함수에 회전형 분기를 연결한다. 레이캐스트는 `arenaRay`, 손용 모서리는 `arenaHandEdges`, 발용 접촉면은 `arenaSupport`를 쓴다. 몸통·벽 등 기존 상자에는 원래 분기를 사용한다. 팔·손 이동의 구 검사에서는 위치를 `arenaLocal`로 바꾸고 반작용 방향을 `arenaVector`로 되돌린다. 캐릭터와 장애물의 기존 회귀 시험을 최신 빌드에서도 실행한다.
5. 손 잡는 축은 `edge.up`으로 회전하고, 발을 딛는 자세는 반환된 표면 법선으로 정렬한다. 손가락 접촉 후보의 깊이와 거리에는 회전형 홀드의 `arenaPosePenetration`과 `arenaPoseDistance`를 사용한다. 초기 통합 시 어깨와 손목 한계는 최신 몸 시스템의 값을 사용한다.

회전형 충돌체는 방향이 있는 상자 모델이다. 둥근 표면 전체와 포켓 안쪽의 정밀 접촉, 각도에 따른 손 마찰과 엄지 압착은 후속 접촉 모델에서 다룬다. 몸통 이동은 엔진의 기존 넓은 후보 검사를 일부 사용한다. 대회장 빌드에서 상자에 닿는 지점과 가동 범위를 분리해 확인할 수 있다.

## 레퍼런스

- 볼더링 경기 벽의 홀드 배치와 외형. [World Climbing · Seoul 2025 Boulder](https://www.worldclimbing.com/photos/ifsc-climbing-world-championships-seoul-2025-boulder)
- 연결된 경사 벽과 볼륨 배치. [Walltopia · Indoorwall Jaca](https://cdn.walltopia.com/wp-content/uploads/20240112212646/Walltopia_Projects_Ref_list_Spain_Portugal-2.pdf#page=22)

추락·재잡기·로프·충돌 설계는 기존 문서를 함께 포함했다.
