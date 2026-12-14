# 편집 원본과 재생성

`Granite_Piton_Crag_R1.blend`를 열면 시각 바위, 시각 전용 실금, 땅과 편집용 충돌 컬렉션이 나뉘어 있습니다. 충돌 컬렉션은 기본적으로 뷰포트/렌더에서 숨겨져 있습니다. `00_Geology_Source_and_Cutters`는 홈을 파기 전 바위와 커터의 참고 원본입니다.

실금 데칼과 물리 홈은 구분합니다. 민벽 형상을 바꿀 때에는 자연 손 턱이 새로 생기지 않았는지 검사하고, 그 위의 points/normals도 새 면에 맞춰야 합니다.

Python3, Blender4.3.2, Node20 이상으로 제작했습니다. 제공한 텍스처를 읽으므로 네트워크나 이미지 생성 호출 없이 새 폴더에 재생성할 수 있습니다.

```bash
python source/rebuild.py --out /new/empty/piton_output --blender blender --render --diagram
```

`--render`와 `--diagram`은 선택 사항입니다. `--diagram`은 NumPy·Matplotlib·한글 글꼴을 사용합니다. 코어 생성/검사에는 외부 Python 패키지를 설치할 필요가 없습니다. `--out`에는 새 빈 폴더를 지정합니다.

프로그램 순서는 지형 생성 → 실제 시각/충돌 GLB와 Blender 원본 → 게임 지형 함수로 정적 검사 → 선택적 실제 GLB 렌더/도면입니다.

- `build_geometry.py`: 11개 자연 틈과 4개 시각 실금의 기준 좌표. 손 모서리의 짧은 분할 변을 합치면서 바닥/벽의 꺾임은 보존합니다. 정상 앞쪽의 긴 모서리는 처음부터 한 변으로 지었습니다.
- `build_scene.py`: 재질과 실제 내보내기. 실금은 collision 목록에 넣지 않습니다. 단색 선과 풀의 색은 ArtTint에 구워 glTF에도 같은 색으로 들어갑니다.
- `validate_piton.mjs`: 실제 최종 충돌 GLB, 1mm 좌표 합치기, 현재 `terrain.js`의 원래 함수를 사용합니다.
- `render_asset.py`: 전달할 GLB를 빈 장면에 다시 불러와 촬영합니다. 실금 확대는 5m 거리·100mm 렌즈로 세부를 본 이미지이며 일반 게임 시야각의 화면이 아닙니다.

렌더 조명은 제안값이며 게임 화면과 같다고 보장하지 않습니다. 확대 렌더는 가는 금의 재질 확인용입니다. 실제 5m 가독성은 게임 카메라와 해상도에서 확인해야 합니다.

시각 바위 형상을 수정하면 충돌 바위에도 같은 형상을 반영하거나 프로그램으로 함께 재생성합니다. 선택적인 tools/inspect_delivery.py는 재생성 폴더와 비교하며 NumPy·Pillow가 필요합니다.
