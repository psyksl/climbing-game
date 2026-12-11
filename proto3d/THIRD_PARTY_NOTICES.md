# 외부 자료 고지 (proto3d)

이 폴더의 코드·빌드에 들어간 외부 자료와 그 조건이다. 저장소에 넣지 않는 자료(Mixamo·CMU·참고 영상·사용자 녹화·"The Way Up" 영상, Handz 손 모델)는 여기에 적지 않는다 — `CLAUDE.md`의 "자료·저장소" 절.

## three.js (MIT)

빌드(`climb3d.html` 등)에 묶여 들어간다. 판 번호는 빌드 머리의 주석에 적는다.

## Quaternius Universal Animation Library 2 — 남성 마네킹 (CC0)

`src/human_data.json`(메시·뼈를 옮긴 값). CC0이라 고지 의무는 없지만 출처를 적어 둔다.

## Poly Haven 사진 스캔 바위 (CC0)

p3d-0.23.3부터 개인 빌드 `MAP=scan`(스캔 바위 시험장)에만 들어간다. 저장소에는 넣지 않는다(크기). `tools/fetch_polyhaven.mjs`가 받는다.
- `mountainside`, `namaqualand_cliff_02` — https://polyhaven.com (CC0 · https://polyhaven.com/license). 그물과 질감을 그대로 쓰고, 물리 면은 그물을 줄여서 만든다(`tools/scan_map.mjs`). CC0이라 고지 의무는 없지만 출처를 적어 둔다.

## Immersive Web Emulation Runtime (IWER) — 손 자세 자료 (MIT)

- 쓴 것: `packages/iwer/src/device/configs/hand/`의 `relaxed.ts`·`pinch.ts`(손 관절 행렬)와 `library.ts`의 `handPoseAngles`(자세 각), `builder.ts`의 자세 만드는 셈.
- 옮긴 곳: `src/hand_iwer.json`(숫자 — `tools/iwer_hand.mjs`가 만든다. **수정함**: 관절 행렬을 지역 자리·회전으로 풀었고, pinch를 각으로 풀었다), `src/handpose.js`(셈을 옮김 — **수정함**: three.js로 다시 씀, 손가락 하나만 만드는 길 추가), `src/handfit.js`(마네킹 손에 옮기고 홀드에 맞추는 부분은 새로 쓴 것).
- p3d-0.17.7부터. 받은 원본 묶음은 사용자가 준 것이며 저장소에 넣지 않는다.

```
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

빌드 안에는 `hand_iwer.json`의 `license` 칸(위 전문)이 그대로 들어간다.
