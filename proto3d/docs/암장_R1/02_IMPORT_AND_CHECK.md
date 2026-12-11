# 가져오기 · 게임에서 검사

## 좌표와 자료

`crag.json`은 기존 rock.json처럼 Blender Z-up, 바위 앞은 -Y입니다. 게임은 `(x,z,-y)`로 변환합니다. GLB 자체는 Blender glTF 내보내기를 거친 표준 Y-up이고, **이미 게임 축입니다. GLB를 다시 회전하면 안 됩니다.**

`routes[].stops[]`는 기존의 p/action/normal/label 형식을 유지했습니다. `hand_lips`와 `detected_lip_catalogue`는 충돌 GLB에서 다시 찾은 검사용 목록입니다. 게임은 계속 충돌 면에서 손 턱을 찾도록 두세요. 어려움의 우회 턱은 `alternative_stops`와 `bypass`에 있으며, 실제 충돌 면에도 있습니다.

원래 변환 도구는 폴더 이름으로 파일 이름을 결정하므로 **crag 폴더를 그대로 유지**하세요. 현재 구현은 rock/cliff/snow라는 폴더 이름만 강제하지 않습니다.

```bash
node tools/terrain_map.mjs /path/to/Granite_Crag_R1/crag /new/generated/crag
```

위 명령은 **현재 게임의 tools/terrain_map.mjs**를 게임 프로젝트 위치에서 실행하는 예입니다. 들어 있는 reference 사본은 비교용입니다. 새 맵 선택 항목과 그림 GLB 등록은 현재 게임의 맵 빌드 연결부에서 추가해야 합니다. 전달한 `checks/terrain.json`은 기준 커밋으로 만든 게임 좌표 자료이며, 현재 코드가 달라졌으면 원래 도구로 다시 변환하세요.

## 현재 게임 입력 검사 도구

현재 로컬 게임의 `src`, `test/map_check.mjs`, `node_modules/three`, `assets_local/uta/acts_merged.json`, `clips_uta.json`이 필요합니다. 받은 동작 자료는 이 ZIP에 없습니다.

```bash
node tools/run_game_check.mjs --project /path/to/climbing-game/proto3d --out /new/crag-report --route all --seconds 2400
```

한 길씩 실행하려면 `--route easy`, `medium`, `hard`를 씁니다. 세 길을 순차 실행하므로 시간 한도도 길마다 적용됩니다.

도구는 새 보고서 폴더에 현재 게임 소스·검사기를 복사합니다. 그 사본에서만 `natrock.js`를 이번 면 자료를 공급하는 작은 연결 파일로 바꿉니다. **물리·캐릭터·입력·후보 선택·탐색·정상 판정 코드는 그대로** 씁니다. MAP=natrock을 쓰므로 scan의 손 높이만으로 정상 처리하는 우회 판정이 없습니다. 각 길의 실제 정상 윗면에 서야 합니다. 시작점·목표는 검사할 길에 맞춰 선택합니다. XR은 이웃 길로 갈아타지 않도록 중심 ±1.9m를 검사합니다.

보고서에는 실제 검사한 코드·충돌 파일 해시, 종료 상태, 정상에 선 자세 수, 남은 탐색 대기를 남깁니다. 모션 자료나 결과 JSON이 없으면 통과로 처리하지 않습니다. 정상 경로를 찾았더라도 전체 탐색 완료·경로 재입력·사람 플레이와는 구분해서 보고하세요. 이 연결 도구는 구문 검사와 파일 누락 시 중단을 확인했으며, 여기서는 모션 자료가 없어 전체 실행하지 못했습니다.

## 막힐 때 돌려줄 자료

길 이름, 마지막 성공 손·몸 좌표, 다음 시도 좌표, 실패 메시지, 검사기 결과 JSON, 그 위치의 화면을 함께 보내 주세요. 손 턱을 임의로 더하는 대신 실제 모양·간격·몸 공간 원인을 보고 다음 개정을 합니다.
