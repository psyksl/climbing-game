# 원본 편집과 프로그램

`Wild_Gorge_R4.blend`를 Blender 4.3 이상에서 엽니다. 텍스처는 파일 안에 패킹되어 있습니다. 메인 `GraniteCrag`와 낙석·경사 암반은 편집 가능한 mesh입니다. `00_Editable_Geology_Cutters`는 숨긴 조각 전 원본과 7개 커터입니다. 최종 굴곡은 생성 코드의 `detailed_front` 변형으로 적용되므로 커터부터 재구성하려면 아래 프로그램을 사용하세요.

`Geology_Source_R4.blend`는 지형 생성 단계의 보조 원본입니다. 충돌 컬렉션은 기본적으로 뷰포트/렌더에서 숨겨져 있습니다. 시각 메인 바위의 형상을 바꾸면 충돌 모델도 같은 형상에서 다시 내보내야 합니다.

## 새 폴더에서 재생성

Python3, Blender 4.3.2, Node20 이상을 사용합니다. 기존 생성 텍스처를 읽으므로 이미지 생성이나 네트워크 연결이 필요 없습니다.

```bash
python source/build_wild_gorge.py --out /new/empty/r4_output --blender blender --render
```

이 프로그램은 지형 생성 → 게임용 GLB/Blender 원본 생성 → 실제 GLB 정적 검사 → 선택적으로 실제 GLB 렌더 순서로 실행합니다. 이미 내용이 있는 출력 폴더를 덮어쓰지 않습니다. `textures/granite_scan_basecolor.png`는 생성된 원본 이미지 에셋으로 함께 보관되어 있습니다. `make_art_textures.py`는 보조 입자/노멀/바닥/솔잎 재질을 재생성하는 선택 도구이며 이 원본 이미지를 대체하지 않습니다.

`source/validate_crag.mjs`는 외부 npm 의존성 없이 고정된 게임 terrain 코드의 함수를 실행합니다. `reference/PROVENANCE.json`의 커밋 기준이며, 현재 Claude 프로젝트가 달라졌다면 현재 게임에서도 별도 검사해야 합니다.
