# 3D 모델 만들기 (Blender)

게임의 3D 모델과 벽·바닥 무늬는 모두 이 폴더의 스크립트로 만듭니다. 게임을 실행하거나 배포할 때는 필요 없고, 모양을 고칠 때만 씁니다.

준비(한 번만):

```sh
python3 -m venv .venv-blender && .venv-blender/bin/pip install bpy pillow      # Blender 5.3을 파이썬 모듈로 설치 (Python 3.13)
mkdir -p /tmp/pack && cd /tmp/pack && npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer
```

다시 만들기(저장소 루트에서, `PY=.venv-blender/bin/python`):

| 만드는 것 | 명령 |
|---|---|
| 캐릭터 8명(뼈대·동작) | `$PY tools/blender/characters.py /tmp/glb` |
| 탈것·건물 장식·소품 | `$PY tools/blender/world.py /tmp/glb` |
| 총·손(`guns.js`의 도형을 고친 뒤) | `node tools/blender/shapes.mjs /tmp/guns.json && $PY tools/blender/guns.py /tmp/guns.json /tmp/glb` |
| 벽·바닥 무늬 | `$PY tools/blender/textures.py assets/textures [무늬 이름 …]` |
| 웹용으로 압축 | `cp tools/blender/pack.mjs /tmp/pack/ && (cd /tmp/pack && node pack.mjs /tmp/glb "$OLDPWD/assets/models")` |

`guns.js`의 총 도형을 바꾸고 `guns.glb`를 다시 만들지 않으면 그 부품은 다듬지 않은 기본 도형으로 나오고, `npm test`가 알려 줍니다.
