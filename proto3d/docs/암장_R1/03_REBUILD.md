# 재생성 프로그램

Python 3 + numpy + Pillow, Blender 4.3.2(검증 버전), Node 22+를 사용합니다. 외부 사진·스캔·유료 텍스처 없이 고정 시드 2314로 만듭니다.

```bash
python source/build_crag.py --out /new/crag-rebuild
```

Blender가 PATH에 없다면 `--blender /path/to/blender`를 추가합니다. 그림도 만들려면 `--render`를 추가합니다. 기존 폴더를 덮어쓰지 않도록 새 출력 폴더만 받습니다.

생성 순서: 원래 절리·플레이크 껍질과 질감 만들기 → Blender로 보이는/충돌 GLB 내보내기 → 기준 게임 함수로 정적 검사. 프로그램은 실패하면 그 단계에서 멈춥니다. `render_crag.py`는 내보낸 실제 GLB를 다시 읽어 그립니다.

`make_crag.py`의 DESIGNS는 길 높이·시작점, modules는 손 턱의 위치·폭·깊이·모양, profile은 큰 면의 각도를 정합니다. 높이 간격이나 쉬는 턱을 바꾸면 인접 면이 겹치지 않는지와 손 검출을 다시 검사해야 합니다.

`checks/reproducibility.json`은 새 폴더에서 다시 만든 두 GLB와 길 JSON의 바이트 비교 결과입니다. `PACKAGE_MANIFEST.json`의 SHA256은 전달 파일 무결성 확인용입니다.
