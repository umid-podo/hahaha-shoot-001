"""건물 벽·바닥 무늬(반복 타일)를 실제 입체로 만들어 Cycles로 구운 뒤 webp로 저장한다.

실행: python textures.py <내보낼 폴더> [무늬 이름 ...]   (bpy와 함께 pillow가 필요하다)
무늬마다 <이름>-c(색 × 그늘), -n(노멀), -s(G 거칠기·B 금속성), -e(빛나는 창문·등) 를 만든다.
타일 좌표: 오른쪽 X, 위 Y, 밖으로 Z. 원점은 왼쪽 아래, 크기는 게임 단위.
"""
import os
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403

TILES = {}


def tile(name, w, h, px=512, py=None, grime=0.12, glow=False):
    def deco(fn):
        TILES[name] = (fn, w, h, px, py or px, grime, glow)
        return fn
    return deco


def slab(w, h, x, y, z, material, t=4, bevel=1.5, seg=2):
    """벽에 붙은 판: 가운데 (x, y), 앞면 높이 z, 두께 t"""
    return box(w, h, t, material, bevel, seg).move(x, y, z - t / 2)


@tile('tower', 960, 960, 1024, glow=True)
def tower(n):
    """밤 빌딩: 층마다 창 네 개, 층 사이 콘크리트 띠와 기둥"""
    rnd = random.Random(11)
    conc, frame, sill = mat('#59616F', 0.05, 0.85), mat('#23272F', 0.7, 0.4), mat('#8A8F98', 0.05, 0.85)
    dark = mat('#16202F', 0.5, 0.14)
    warm = [mat(c, 0, 0.4, e, s) for c, e, s in (('#5A4526', '#FFC979', 0.75), ('#5A4F3A', '#FFE3AE', 0.9), ('#33414F', '#A9D2F5', 0.45), ('#4A3420', '#FFA75A', 0.55))]
    n.add(slab(960, 960, 480, 480, 0, conc, 4, 0))
    for r in range(4):
        y0 = r * 240
        n.add(slab(960, 34, 480, y0 + 17, 11, sill, 14, 2.5), slab(960, 8, 480, y0 + 38, 16, sill, 18, 2))
        for c in range(4):
            x = 120 + c * 240
            n.add(slab(34, 206, x - 120, y0 + 137, 9, conc, 12, 2.5))
            n.add(slab(178, 164, x, y0 + 136, 5, frame, 6, 1.5))
            lit = rnd.random()
            for s in (-1, 1):
                g = dark if lit > 0.42 else warm[int(rnd.random() * 4)]
                n.add(slab(78, 112, x + s * 42, y0 + 118, 6.4, g, 3, 0.4), slab(78, 30, x + s * 42, y0 + 198, 6.4, g, 3, 0.4))
                if lit <= 0.42 and rnd.random() < 0.5:  # 반쯤 내린 블라인드
                    n.add(*[slab(76, 3, x + s * 42, y0 + 172 - i * 6, 7.6, mat('#C9BC9A', 0, 0.8), 1.4, 0) for i in range(int(rnd.random() * 9) + 2)])
            n.add(slab(186, 7, x, y0 + 53, 13, sill, 12, 1.6))
            if rnd.random() < 0.3:  # 실외기
                n.add(slab(62, 40, x + 44, y0 + 78, 34, mat('#9AA1AB', 0.3, 0.55), 30, 3), cyl(15, 2, frame, 24, 'z', 0.4).move(x + 34, y0 + 78, 34.6), *[slab(1.6, 30, x + 25 + i * 4.5, y0 + 78, 36, sill, 1, 0) for i in range(5)])


@tile('block', 320, 320, glow=True)
def block(n):
    """본부 홀의 강철 구조물: 모서리를 깎은 장갑판·볼트·푸른 표시등"""
    a, b, d = mat('#77808D', 0.55, 0.42), mat('#5C646F', 0.6, 0.45), mat('#262B33', 0.6, 0.5)
    n.add(slab(320, 320, 160, 160, 0, d, 4, 0))
    for x, y, w, h, m in ((80, 160, 150, 310, b), (240, 240, 150, 150, a), (240, 80, 150, 150, b)):
        n.add(slab(w, h, x, y, 9, m, 10, 4, 3))
        n.add(*[cyl(4, 3, M('#A9B2BF', 0.85, 0.3), 6, 'z', 0.8).move(x + sx * (w / 2 - 13), y + sy * (h / 2 - 13), 10) for sx in (-1, 1) for sy in (-1, 1)])
    n.add(slab(92, 210, 80, 170, 12, a, 6, 3), *[slab(76, 7, 80, 96 + i * 16, 14.5, d, 4, 1.4) for i in range(6)])
    n.add(slab(108, 14, 240, 282, 12, d, 6, 2), slab(98, 6, 240, 282, 13.5, mat('#5FCFEA', 0, 0.3, '#35C8F0', 1.6), 3, 1), slab(110, 50, 240, 78, 12, b, 5, 3), *[slab(110, 3, 240, 36 + i * 9, 10.6, d, 3, 0.6) for i in range(2)])


def M(*a):
    return mat(*a)


@tile('pylon', 400, 400, grime=0.2)
def pylon(n):
    """대교 주탑: 붉은 강철 상자 기둥, 리벳 줄과 가로 보강판"""
    a, b, d = mat('#8E3A28', 0.35, 0.6), mat('#7A3122', 0.35, 0.62), mat('#5C2519', 0.35, 0.65)
    n.add(slab(400, 400, 200, 200, 0, d, 4, 0))
    for x in (100, 300):
        n.add(slab(192, 176, x, 292, 6, a, 8, 2), slab(192, 176, x, 108, 6, b, 8, 2))
    n.add(slab(400, 40, 200, 200, 14, a, 14, 2.5), slab(400, 40, 200, 0, 14, a, 14, 2.5), slab(34, 400, 0, 200, 12, b, 12, 2.5), slab(34, 400, 200, 200, 12, b, 12, 2.5))
    rv = [(x, y, 14) for y in (190, 210, -10, 10) for x in range(10, 400, 26)] + [(x, y, 12) for x in (-9, 9, 191, 209) for y in range(30, 400, 26) if abs(y - 200) > 24]
    n.add(*[ball(3.4, a, (1, 1, 0.7), 8, 5).move(*p) for p in rv])


@tile('trailer', 240, 240, 512, grime=0.1)
def trailer(n):
    """대형 트레일러 옆면(세로로 한 번만 놓인다): 은빛 골판·붉은 줄·아래 반사띠"""
    a, d, r = mat('#C3C9D2', 0.75, 0.34), mat('#59616D', 0.7, 0.4), mat('#C43A30', 0.2, 0.4)
    n.add(slab(240, 240, 120, 120, 0, a, 4, 0), *[slab(20, 206, 12 + i * 24, 122, 5, a, 6, 2.4) for i in range(10)])
    n.add(slab(240, 16, 120, 232, 9, d, 10, 2), slab(240, 18, 120, 9, 10, d, 12, 2.4), slab(240, 22, 120, 54, 7.4, r, 4, 0.8), slab(240, 5, 120, 74, 7.4, mat('#F2F4F7', 0.1, 0.4), 4, 0.6))
    n.add(*[slab(22, 6, 30 + i * 60, 10, 11.4, mat('#FF9A3A' if i % 2 else '#F2F4F7', 0, 0.3), 3, 0.8) for i in range(4)], *[ball(1.8, d, (1, 1, 0.7), 8, 5).move(12 + i * 12, 232, 9) for i in range(20)])


@tile('bus', 240, 240, 512, grime=0.08, glow=True)
def bus(n):
    """버스 옆면(세로로 한 번만): 노란 차체, 큰 창문 두 칸, 검은 줄"""
    a, d, g = mat('#E8A41F', 0.15, 0.35), mat('#1B1E24', 0.3, 0.5), mat('#1A2838', 0.6, 0.1)
    n.add(slab(240, 240, 120, 120, 0, a, 4, 0), slab(240, 96, 120, 152, 3, d, 4, 1))
    n.add(*[slab(106, 78, 60 + i * 120, 152, 5, g if i else mat('#3A3A30', 0, 0.3, '#FFE2A8', 0.35), 3, 5, 3) for i in range(2)], *[slab(106, 2.4, 60 + i * 120, 172, 6, d, 2, 0.6) for i in range(2)])
    n.add(slab(240, 12, 120, 216, 6, a, 6, 3), slab(240, 7, 120, 82, 5, d, 4, 1.6), slab(240, 5, 120, 68, 5, d, 4, 1.6), slab(240, 30, 120, 15, 5, mat('#C98A12', 0.15, 0.4), 6, 2.4), *[slab(1.6, 58, x, 46, 3, d, 2, 0) for x in (0, 120, 240)])


@tile('white', 240, 240, 512, grime=0.05)
def white(n):
    """하얀 섬의 도자기 타일"""
    a, b, d = mat('#F1F4F8', 0, 0.38), mat('#E6EBF2', 0, 0.42), mat('#AEB9C8', 0, 0.8)
    n.add(slab(240, 240, 120, 120, 0, d, 4, 0))
    for i in range(2):
        for j in range(2):
            x, y = 60 + i * 120, 60 + j * 120
            n.add(slab(115, 115, x, y, 7, a if (i + j) % 2 else b, 8, 4.5, 3))
            if (i + j) % 2 == 0:
                n.add(slab(74, 74, x, y, 8.6, a, 4, 3, 3))
    n.add(*[cyl(5, 3, mat('#8FA0B5', 0.5, 0.35), 20, 'z', 0.8).move(x, y, 7.4) for x in (0, 120, 240) for y in (0, 120, 240)])


@tile('roof', 512, 512, 1024, grime=0.2)
def roof(n):
    """옥상 바닥: 콘크리트 보도블록"""
    rnd = random.Random(4)
    n.add(slab(512, 512, 256, 256, 0, mat('#5E5B55', 0, 0.95), 4, 0))
    tones = ('#A19C93', '#9B968D', '#A6A198', '#959087')
    for i in range(4):
        for j in range(4):
            p = box(124.6, 124.6, 8, mat(rnd.choice(tones), 0, 0.92), 1.8, 2)
            n.add(p.rot('X', rnd.uniform(-0.25, 0.25)).rot('Y', rnd.uniform(-0.25, 0.25)).move(64 + i * 128, 64 + j * 128, 2))


@tile('plate', 512, 512, 1024, grime=0.16)
def plate(n):
    """본부 홀 바닥: 이음새를 깎은 강철판과 미끄럼 방지 무늬"""
    a, b, d, y = mat('#5D6571', 0.65, 0.42), mat('#525963', 0.65, 0.46), mat('#23272E', 0.6, 0.6), mat('#D9A62E', 0.1, 0.55)
    n.add(slab(512, 512, 256, 256, 0, d, 4, 0))
    for i in range(2):
        for j in range(2):
            x, yy = 128 + i * 256, 128 + j * 256
            n.add(slab(250, 250, x, yy, 5, a if (i + j) % 2 else b, 6, 3, 3), *[cyl(4.6, 2, mat('#9AA4B1', 0.85, 0.3), 16, 'z', 0.5).move(x + sx * 110, yy + sy * 110, 5) for sx in (-1, 1) for sy in (-1, 1)])
            if (i + j) % 2 == 0:
                n.add(*[ball(1, a, (7, 1.9, 1.5), 8, 5).rot('Z', 45 if (p + q) % 2 else -45).move(x - 90 + p * 15, yy - 90 + q * 15, 5) for p in range(13) for q in range(13)])
            else:
                n.add(slab(150, 10, x, yy, 6, y, 2.4, 0.6), slab(210, 210, x, yy, 5.8, a, 2, 1.2), slab(150, 10, x, yy + 70, 6.4, y, 2, 0.6))


@tile('wall', 400, 300, 512, 384, grime=0.12, glow=True)
def wall(n):
    """본부 홀 벽: 아래 짙은 허리판, 위 밝은 패널, 배관과 간접등"""
    a, b, d = mat('#7C8592', 0.25, 0.6), mat('#474E59', 0.45, 0.5), mat('#23272E', 0.5, 0.55)
    n.add(slab(400, 300, 200, 150, 0, d, 4, 0))
    n.add(*[slab(192, 160, 100 + i * 200, 214, 8, a, 9, 4, 3) for i in range(2)], *[slab(192, 112, 100 + i * 200, 62, 10, b, 11, 4, 3) for i in range(2)])
    n.add(*[slab(150, 5, 100 + i * 200, 30 + k * 13, 11.6, d, 3, 1) for i in range(2) for k in range(4)], slab(400, 8, 200, 126, 9, mat('#FFE9B8', 0, 0.3, '#FFDFA0', 1.4), 6, 1.6))
    n.add(tube([(0, 286, 14), (400, 286, 14)], 6, mat('#8E98A6', 0.85, 0.3), 14), tube([(0, 272, 12), (400, 272, 12)], 3.4, mat('#C2662E', 0.7, 0.35), 12), *[slab(9, 34, x, 281, 18, d, 14, 1.6) for x in (0, 200)])


@tile('concrete', 480, 480, 512, grime=0.22)
def concrete(n):
    """노출 콘크리트 벽: 거푸집 이음과 못 구멍"""
    c = ('#9C978D', '#969188', '#A29D93')
    n.add(slab(480, 480, 240, 240, 0, mat('#6E6A62', 0, 0.95), 4, 0))
    for j in range(2):
        for i in range(2):
            x, y = 120 + i * 240, 120 + j * 240
            n.add(slab(237, 237, x, y, 4, mat(c[(i + 2 * j) % 3], 0, 0.92), 5, 1.4))
            n.add(*[lathe([(4.2, 7.5), (4.4, 5.6), (1, 4.6), (1, 0.1)], mat('#5E5A53', 0, 0.95), 20, 'z', (False, False)).move(x + sx * 74, y + sy * 74, 0) for sx in (-1, 1) for sy in (-1, 1)])


@tile('deck', 256, 256, 512, grime=0.14)
def deck(n):
    """고지대·다리 위 철판: 볼록한 미끄럼 방지 무늬"""
    a, d = mat('#79838F', 0.6, 0.45), mat('#2B3038', 0.5, 0.6)
    n.add(slab(256, 256, 128, 128, 0, d, 4, 0), slab(251, 251, 128, 128, 4, a, 5, 2.4, 3))
    n.add(*[ball(1, a, (8.5, 2.4, 1.9), 8, 5).rot('Z', 45 if (p + q) % 2 else -45).move(16 + p * 16, 16 + q * 16, 4) for p in range(15) for q in range(15)])
    n.add(*[cyl(4, 2, mat('#A9B2BF', 0.85, 0.3), 14, 'z', 0.5).move(x, y, 4.4) for x in (9, 247) for y in (9, 247)])


# ── 굽기 ──
def nodes_for(m, mode):
    """재질을 굽는 종류에 맞게 바꾼다"""
    t = m.node_tree
    b = t.nodes.get('Principled BSDF')
    if b:
        m['c'], m['s'] = b.inputs['Base Color'].default_value[:3], (0, b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value)
        k = b.inputs['Emission Strength'].default_value
        m['e'] = [v * k for v in b.inputs['Emission Color'].default_value[:3]] if k and m.name and b.inputs['Emission Color'].default_value[:3] != (1, 1, 1) else [0, 0, 0]
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    if mode == 'normal':
        geo, mul, add, em = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeVectorMath'), t.nodes.new('ShaderNodeVectorMath'), t.nodes.new('ShaderNodeEmission')
        mul.operation, add.operation = 'SCALE', 'ADD'
        mul.inputs['Scale'].default_value = 0.5
        add.inputs[1].default_value = (0.5, 0.5, 0.5)
        t.links.new(geo.outputs['Normal'], mul.inputs[0])
        t.links.new(mul.outputs[0], add.inputs[0])
        t.links.new(add.outputs[0], em.inputs['Color'])
        t.links.new(em.outputs[0], out.inputs[0])
    elif mode == 'surf' or (mode == 'glow' and max(m['e']) > 0):
        em = t.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (*m['s' if mode == 'surf' else 'e'], 1)
        t.links.new(em.outputs[0], out.inputs[0])
    else:
        d = t.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs['Color'].default_value = (*m['c'], 1)
        t.links.new(d.outputs[0], out.inputs[0])


def render(path, w, h, samples):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    os.remove(path)
    return px.reshape(h, w, 4)[::-1, :, :3]


def noise(w, h, power, seed):
    """이음새 없이 되풀이되는 얼룩(주파수가 낮을수록 센 잡음, -1~1)"""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.normal(size=(h, w)))
    k = np.hypot(np.fft.fftfreq(h)[:, None] * h, np.fft.fftfreq(w)[None] * w)
    k[0, 0] = 1
    f /= k ** power
    f[0, 0] = 0
    a = np.fft.ifft2(f).real
    return np.clip(a / (a.std() * 2.5), -1, 1)


def bake(name, out):
    fn, w, h, px, py, grime, glow = TILES[name]
    reset()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y = px, py
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.view_settings.view_transform = 'Raw'
    world = bpy.data.worlds.new('w')
    sc.world = world
    world.use_nodes = True
    n = Node(name)
    fn(n)
    ob = build(n)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            if i or j:
                c = bpy.data.objects.new('copy', ob.data)
                c.location = (i * w, j * h, 0)
                bpy.context.collection.objects.link(c)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(w, h)
    cam.data.clip_end = 2000
    cam.location = (w / 2, h / 2, 500)
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    res = {}
    for mode, samples, sky in (('color', 96, 1), ('normal', 16, 0), ('surf', 8, 0)) + ((('glow', 96, 0),) if glow else ()):
        for m in ob.data.materials:
            nodes_for(m, mode)
        world.node_tree.nodes['Background'].inputs[0].default_value = (sky, sky, sky, 1)
        res[mode] = render(os.path.join(out, 'tmp.exr'), px, py, samples)
    stain = noise(px, py, 1.35, len(name)) * grime + noise(px, py, 0.6, len(name) + 1) * grime * 0.35
    color = np.clip(res['color'] * (1 + stain[..., None]), 0, 1)
    res['surf'][..., 1] = np.clip(res['surf'][..., 1] * (1 + stain * 0.8), 0.04, 1)
    enc = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - 0.055)

    def save(suffix, a, q=82):
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, f'{name}-{suffix}.webp'), quality=q, method=6)
    save('c', enc(color))
    nm = res['normal'] * 2 - 1
    nm /= np.linalg.norm(nm, axis=2, keepdims=True) + 1e-6
    save('n', nm * 0.5 + 0.5, 88)
    save('s', res['surf'], 75)
    if glow:
        save('e', enc(np.clip(res['glow'], 0, 1)))
    print(f'## {name}', flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for t in sys.argv[2:] or TILES:
        bake(t, sys.argv[1])
