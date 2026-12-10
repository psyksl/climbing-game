# 가져오기·검사·재생성

## 게임 데이터 가져오기

```bash
node tools/install_r8.mjs /현재프로젝트/proto3d/docs/부두사무동_R8
```

대상 폴더는 새 빈 폴더여야 한다. 기존 파일 덮어쓰기는 거부한다. 복사되는 파일은3개의 게임JSON과 `Quay_Office_R8.glb`다. 개인 빌드에서 맵 입력 경로와 GLB 참조를 새 폴더·파일로 맞춘다. 현재 게임 소스를 이전0.18.36 프로그램으로 교체하지 않는다.

기존 `r5_map.mjs`는 구조물 이름 목록에 없는 R8 부위를 다르게 분류할 수 있다. 동봉한 런타임JSON은 같은 상자 카탈로그에서 직접 생성했으므로 그대로 읽는다. `quay-office`, revision8, 기존 `makeAlleyWorld` 데이터 스키마를 사용한다. 배관 항목의 윗발판 ID도 이 카탈로그의 ID다.

## 클로드의 현재 게임 검사기 실행

```bash
node tools/run_game_checker.mjs /현재프로젝트/proto3d /새로운_R8_검사결과폴더
```

- 현재 프로젝트의 `src`와 **원래** `test/map_check.mjs`를 별도 작업 폴더로 복사한다. 원래 계산 코드를 고치지 않는다.
- 기존 `node_modules`와 `assets_local`은 로컬 디렉터리 링크로 사용한다. 구매 자료를 이 인수 묶음에 넣거나 외부로 보내지 않는다.
- 원래 검사기가`MAP=quay`를R7 폴더명으로 읽으므로 **격리 사본의 그 폴더**에만 R8 데이터를 넣는다. 원 프로젝트의R7 파일은 바꾸지 않는다.
- 기본`MAXN=4000`, `MAXT=3000`, 높이1·3·6·9·12·15·18·21·24m로 실행한다.6m는 결과에 표시하되 합격 판정에서 제외한다.1·3m 최소4개, 권장6개 이상으로 기록하고 중부3~4·상부2·정상1을 비교한다.
- `acts_merged.json`·`clips_uta.json`·현재 검사기·three 의존성이 없으면 명확히 중단한다. 원래 검사기가 자료 없이 종료코드0을 낸 것을 통과로 세지 않는다.
- 결과JSON, 로그, 코드/데이터 해시, 아직 펼치지 않은 자세 수를 남긴다. 탐색이 한도에 걸렸거나 목표에 맞지 않으면 종료코드2다. 기록을 보고 범위를 늘리거나 맵을 조정한다. 숫자가 맞아도 검사기의 샘플 한계와 사람 플레이 확인은 별도다.

그 다음 입구1~6 각각에서 처음부터 지붕 도착까지 게임 입력으로 연속 재생한다. 새 중부 옆 이동, 서서 뛰어 잡기, 배관 끝 출구를 따로 확인하고 개인 빌드로 사용자가 조작한다. 손 이동 단계 비율은 이 재생·검사 결과로 보고한다.

## 정적 검사 재실행

Python3.10 이상·NumPy가 필요하다.

```bash
python tools/validate_r8.py building checks_local
python tools/authored_bands.py building checks_local
```

첫째는 상자·서기·보행·턱 공간 검사, 둘째는 **설계 경로 그래프만**의 높이 집계다. 둘째를 게임 맵 검사기의 대체품으로 쓰지 않는다. 새 보고서 폴더를 지정하면 동봉 증거를 덮어쓰지 않는다.

## 모델 재생성

Blender4.3.2와 동봉 NumPy로 생성했다.

```bash
blender -b --python-exit-code 1 --python source/build_quay_r8.py -- building rebuilt/building
```

`source`의3개 파일은 같은 폴더에 둔다. 생성 결과의 GLB·JSON을 새 출력 폴더에서 재생성해 제출본과 비교한 기록을`checks/reproducibility.json`에 넣었다. 렌더·HTML뷰어는 게임 재생이 아니다.
