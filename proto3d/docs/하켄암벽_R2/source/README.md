# 생성·검사 프로그램

검증한 환경: Python 3.12, Blender 4.3.2, Node 24.24.0. Python 의존성의 실제 사용 버전은 상위 `requirements.txt`에 고정했다. Blender의 `bpy`는 Blender 내장 파이썬에서 실행한다.

## 전체 재생성

패키지 루트에서 실행한다. `--out`은 새 빈 폴더여야 한다.

```bash
python3 -m pip install -r requirements.txt
python3 source/rebuild.py --out ../piton_r2_rebuilt --blender blender --render --diagram
```

Windows 예:

```powershell
py -3.12 -m pip install -r requirements.txt
py -3.12 source/rebuild.py --out ../piton_r2_rebuilt --blender "C:\Program Files\Blender Foundation\Blender 4.3\blender.exe" --render --diagram
```

Blender 경로는 설치 위치에 맞춘다. Node와 Python 명령은 PATH에서 찾는다. 질감은 전달된 원본을 그대로 복사하며 재생성에 이미지 생성 서비스나 게임 저장소 접속은 필요하지 않다. 렌더 옵션을 생략하면 모델과 정적 검사까지만 생성한다.

## 개별 프로그램

| 파일 | 역할 |
|---|---|
| `build_geometry.py` | 매개변수 → 닫힌 암벽 메시·민벽·실금 JSON |
| `build_scene.py` | Blender 원본·표시 GLB·충돌 GLB·조명 JSON |
| `validate_piton.mjs` | 전달 충돌 GLB를 게임 원본 함수로 검사하고 경로 stop 생성 |
| `finalize_native.py` | 최종 경로·검사 결과·생성 코드를 Blender 원본에 내장 |
| `render_asset.py` | 표시 GLB를 빈 장면에 다시 불러와 정면·옆·확대 렌더 |
| `plot_sections.py` | 정확한 좌표 기반 구간·실금 도면 |
| `project_routes.py`, `annotate_routes.py` | 같은 카메라 투영을 사용한 A/B 색상 안내 그림 |
| `../tools/inspect_native.py` | Blender 원본 재개방·이미지 내장·색상 검사 |
| `../tools/inspect_delivery.py` | 모든 물리 표면 정합·텍스처·새 폴더 재생성 해시 비교 |

추가 검사:

```bash
blender -b Granite_Piton_Crag_R2.blend --python tools/inspect_native.py -- .
python3 tools/inspect_delivery.py . ../piton_r2_rebuilt
```

암벽은 외벽에서 정확한 다각형 틈을 빼고, 측면과 평면 후벽을 연결해 만든다. 플레이크의 앞쪽 5cm는 주변 외벽에 이어진다. 틈 후벽을 한 평면으로 유지해 내부 삼각형 대각선이 가짜 손 턱이 되는 현상을 막았다. 귀 자르기 삼각분할은 동봉한 `earcut_vendor.py`를 사용하며 라이선스는 `earcut_LICENSE.txt`다.

반복 생성 비교는 mesh JSON·경로 JSON·두 GLB를 대상으로 한다. Blender 저장 파일 자체의 바이트와 렌더 이미지 바이트는 재현성 비교 대상이 아니다. 색상·질감 이미지는 R1에서 전달한 한 벌을 유지했다. 생성 출처 메모는 `../textures/GENERATED_MATERIAL_PROMPT.txt`에 있다.
