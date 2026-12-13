# Blender 원본과 재생성 프로그램

`Wild_Gorge_R5.blend`는 텍스처를 패킹한 편집용 원본입니다. 메인 `GraniteCrag`와 최종 충돌 참고 컬렉션은 R5 형상입니다. 숨긴 `00_Editable_Geology_Cutters`는 R4 조각 전 원본과 7개 커터를 보존한 참고 자료입니다. R5의 국소 수정까지 재생성할 때는 프로그램을 사용하세요.

Python3, Blender4.3.2, Node20 이상을 사용했습니다. 원본 텍스처가 포함되어 있어 네트워크나 이미지 재생성이 필요 없습니다.

```bash
python source/build_r5.py --out /new/empty/r5_output --blender blender --render
```

출력 폴더는 새 빈 폴더여야 합니다. `--render`는 선택 사항입니다. 프로그램은 R4 기준 mesh에 국소 좌표 수정 → 동일한 재질·배경으로 Blender/GLB 생성 → 최종 GLB 검사 → 선택적으로 GLB 재수입 렌더 순서로 실행합니다.

- `source/patch_geometry.py`: 수정 범위와 좌표 규칙. 새 크랙·별도 부착물·게임 규칙 변경 없음.
- `source/build_art_scene.py`: R4와 같은 장면 구조와 재질을 사용한 R5 내보내기.
- `source/validate_r5.mjs`: 실제 GLB와 현재 게임 지형 함수로 검사. 기울기는 샘플뿐 아니라 진입 사각형과 교차하는 삼각형 전체를 잘라 최대값/면적을 측정합니다.
- `source/plot_validation.py`: `checks` 자료로 정확한 비교 그림을 만듭니다. 선택 도구이며 NumPy·Matplotlib·한글 글꼴이 필요합니다.
- `source/render_r5.py`: 실제 전달 GLB를 빈 Blender 장면에 다시 불러와 렌더링합니다.

`baseline`에는 재생성에 필요한 R4 기준 mesh/충돌/JSON을 포함했습니다. 이 자료를 게임에 별도로 로드하지 않습니다. `checks/delivery_geometry.json`에는 새 폴더 재생성 일치와 시각/충돌 삼각형 일치 검사 결과가 있습니다. .blend는 저장 메타데이터 때문에 파일 바이트 일치를 재생성 기준으로 삼지 않았습니다.

`validation.json`의 `static_geometry_pass`와 `game_script_input_retest`, `human_playtest`는 구분합니다. 이번 묶음에서 뒤의 두 값은 false입니다.
