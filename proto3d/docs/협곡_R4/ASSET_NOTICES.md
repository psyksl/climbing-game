# 에셋 출처

R4 지형, 조각, 배치, 보조 재질과 생성 코드는 이 작업에서 제작했습니다. 외부 스캔·상용 모델·캐릭터·유료 동작 파일을 포함하지 않습니다.

`textures/granite_scan_basecolor.png`는 기본 이미지 생성 도구로 만든 원본 화강암 재질 이미지입니다. 실제 측정 스캔은 아닙니다. 실제 크기는 1254×1254이며 GLB에도 이 해상도로 포함됩니다. 중립 조명, 정면 표면, 회색/베이지 광물 입자와 자연 풍화, 큰 틈·식물·글자·원근 없음이라는 프롬프트로 생성했습니다. 이미지를 직접 게임 모델에 적용했습니다. 다른 미리보기 이미지는 모두 전달하는 실제 GLB를 Blender Cycles로 렌더링한 것입니다.

`reference/src/terrain.js`, `reference/tools/terrain_lib.mjs`, `reference/test/map_check.mjs`는 사용자의 psyksl/climbing-game 프로젝트에서 읽은 검사용 참조 소스입니다. 커밋은 `29b2fb81de9282d4dad185cbf0afaf7a55562379`입니다. 이 묶음은 그 게임 전체를 대체하지 않습니다.
