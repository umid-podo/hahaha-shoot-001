"""탈것·장치·소품(자동차·트럭·탱크·배·헬리콥터·비행기·포탑·엄폐물·컨테이너·옥상 설비)을 만들어 world.glb로 내보낸다.

실행: python world.py <내보낼 폴더> [모델 이름 ...]
노드의 part 속성은 게임에서 움직이는 부품 묶음 이름이다(models.js가 userData.<part>에 모아 준다).
앞은 +X, 위는 +Z, 게임의 오른쪽(+Z)은 여기서 -Y.
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403

MODELS = {}


def model(name, **opt):
    def deco(fn):
        MODELS[name] = (fn, opt)
        return fn
    return deco


def part(name, parent, at, group):
    return Node(name, parent, at, {'part': group})


# 자주 쓰는 재질
def M_(k):
    return {
        'rubber': lambda: mat('#15161A', 0, 0.9), 'dark': lambda: mat('#22252B', 0.4, 0.55), 'black': lambda: mat('#0B0C0F', 0.2, 0.7), 'steel': lambda: mat('#8B94A1', 0.85, 0.32),
        'gun': lambda: mat('#33373F', 0.8, 0.38), 'chrome': lambda: mat('#C9CED6', 0.95, 0.18), 'glass': lambda: mat('#16283C', 0.75, 0.08), 'lamp': lambda: mat('#FFF7D6', 0, 0.3, '#FFF2B0', 1.6),
        'tail': lambda: mat('#FF3B30', 0, 0.3, '#FF2A1A', 1.4), 'yellow': lambda: mat('#FFC53D', 0, 0.55), 'conc': lambda: mat('#9B968C', 0, 0.92), 'glow': lambda: mat('#FF8A2A', 0, 0.3, '#FF6A10', 2.0),
        'cyan': lambda: mat('#7FE7FF', 0, 0.3, '#2AB8E0', 1.8), 'white': lambda: mat('#F2F4F7', 0, 0.5),
    }[k]()


def wheel(parent, x, y, r, w, group='wheels', rim='#AEB6C2', spokes=5):
    """바퀴(축이 Y). 게임에서 rotation.z로 굴린다"""
    n = part('wheel', parent, (x, y, r), group)
    s = 1 if y > 0 else -1
    h = w / 2
    n.add(lathe([(-h, r * 0.66), (-h, r * 0.9), (-h * 0.72, r), (h * 0.72, r), (h, r * 0.9), (h, r * 0.66), (h * 0.5, r * 0.62), (-h * 0.5, r * 0.62)], M_('rubber'), 26, 'y', (False, False)))
    n.add(lathe([(s * h * 0.2, r * 0.05), (s * h * 0.35, r * 0.62), (s * h * 0.96, r * 0.66), (s * h * 0.96, r * 0.6), (s * h * 0.45, r * 0.55)], mat('#3A3F47', 0.8, 0.4), 26, 'y', (False, False)))
    n.add(cyl(r * 0.16, h * 0.9, mat(rim, 0.9, 0.25), 12, 'y', 0.4).move(0, s * h * 0.45, 0))
    for i in range(spokes):
        n.add(box(r * 0.17, h * 0.34, r * 0.56, mat(rim, 0.9, 0.25), 0.5, 1, taper=(1.5, 1)).move(0, s * h * 0.6, r * 0.34).rot('Y', 360 / spokes * i))
    return n


def car(name, paint, stripe, isb):
    l, w = 150, 84

    @model(name, reach=30)
    def make(n):
        p, pd = mat(paint, 0.55, 0.26), mat('#101216', 0.3, 0.6)
        st, gl = mat(stripe, 0.2, 0.35), M_('glass')
        # 차체: 옆모습을 따라 고리로 이어 붙여 매끈한 곡면
        prof = [(-76, 24, 36, 30), (-74, 18, 42, 36), (-66, 14, 44, 39.5), (-46, 12, 44.5, 41.5), (-20, 11, 42.5, 41), (12, 11, 41.5, 41), (40, 12, 40, 41.2), (60, 13, 36.5, 40), (70, 15, 32.5, 37), (75, 18, 28, 32), (76.5, 21, 25, 27)]
        body = loft([ring((x, 0, (lo + hi) / 2), hw, (hi - lo) / 2, 36, (0, 1, 0), (0, 0, 1), 3.6) for x, lo, hi, hw in prof], p)
        n.add(body)
        t = bvh_of([body])
        # 지붕(유리 온실)과 지붕판
        cab = [(-56, 41, 42, 30), (-46, 40, 52, 31.5), (-34, 40, 60, 31.5), (-16, 40, 63.5, 31), (2, 40, 62.5, 30.5), (16, 40, 55, 30.5), (30, 40, 43, 31)]
        n.add(loft([ring((x, 0, (lo + hi) / 2), hw, (hi - lo) / 2 + 0.01, 32, (0, 1, 0), (0, 0, 1), 2.9) for x, lo, hi, hw in cab], gl))
        roof = [(-38, 57.4, 29), (-32, 61.2, 28.2), (-16, 65, 27.4), (0, 64.2, 27.4), (7, 61.6, 27.8), (10, 59.6, 27.8)]
        n.add(loft([ring((x, 0, z), hw, 1.5, 28, (0, 1, 0), (0, 0, 1), 3.4) for x, z, hw in roof], p))
        for s in (1, -1):  # 앞·가운데·뒤 기둥
            for a, b, r in (((9, 27.4, 60.4), (31, 30, 42), 1.7), ((-14, 26.2, 58), (-13, 31.4, 41), 1.4), ((-37, 28.8, 58), (-56, 30, 42.4), 2.8)):
                n.add(tube([(a[0], s * a[1], a[2]), ((a[0] + b[0]) / 2, s * (a[1] + b[1]) / 2 + s * 0.9, (a[2] + b[2]) / 2 + 0.8), (b[0], s * b[1], b[2])], r, p, 8))
            n.add(ball(1, p, (4, 5.4, 3), 14, 8).move(24, s * 40, 46), box(3, 6, 1.6, pd, 0.5).move(24, s * 35.5, 43.6), box(0.8, 7.4, 4, M_('chrome'), 0.3).move(20.6, s * 40, 46))
            # 바퀴집·옆 스커트·문 선·손잡이
            for wx in (-45, 45):
                n.add(cyl(17.6, 9, pd, 28, 'y', 0.4).move(wx, s * 35, 15))
                n.add(torus(17.6, 1.3, p, 'y', 26, 8, math.pi, -math.pi / 2, 2).move(wx, s * 41, 15))
            n.add(box(62, 4, 5, pd, 1.2).move(0, s * 40.4, 11.6))
            n.add(decal(t, [(-13, 17), (-12.2, 17), (-11.6, 40), (-12.4, 40)], pd, 0.12, 3, 'y', s), decal(t, [(27, 17), (27.8, 17), (31, 39), (30.2, 39)], pd, 0.12, 3, 'y', s))
            n.add(tube([(-3, s * 41.6, 35), (0, s * 42.8, 35), (6, s * 42.8, 35), (9, s * 41.6, 35)], 0.9, M_('chrome'), 6))
        n.add(decal(t, [(76, -5), (76, 5), (-76, 5), (-76, -5)], st, 0.35, 5, 'z', 1), box(38, 10, 0.8, st, 0.2).move(-18, 0, 66.3))
        # 앞: 그릴·전조등·안개등, 뒤: 미등 띠·번호판·배기구
        n.add(box(4, 42, 7, pd, 1.6).move(74, 0, 17.5), *[box(1, 40, 0.8, M_('steel'), 0.2).move(76.2, 0, 15.5 + i * 2.2) for i in range(3)])
        for s in (1, -1):
            n.add(box(9, 13, 4.6, M_('black'), 1.4).rot('Z', s * 24).move(70.4, s * 27, 26.4), box(9, 10.6, 2.6, M_('lamp'), 1).rot('Z', s * 24).move(71.4, s * 27, 26.6))
            n.add(box(4, 17, 4.4, M_('tail'), 1.2).rot('Z', -s * 9).move(-75, s * 22, 33.6), cyl(2.6, 7, M_('chrome'), 14, 'x').move(-75, s * 24, 15))
        n.add(box(2, 52, 1.4, M_('tail'), 0.4).move(-76, 0, 34), box(2, 20, 6.4, M_('white'), 0.5).move(-75.6, 0, 25), box(5, 70, 6, pd, 2).move(-72.4, 0, 16))
        if not isb:  # 스포츠카: 뒷날개·보닛 숨구멍
            n.add(box(11, 72, 1.8, p, 0.8).rot('Y', -9).move(-70, 0, 55), *[box(5, 1.8, 13, pd, 0.6).move(-68, s * 26, 48.6) for s in (1, -1)])
            n.add(*[box(10, 1.6, 0.8, pd, 0.3).rot('Z', s * 10).move(47 - i * 4, s * 16, 39.8 + i * 0.35) for i in range(3) for s in (1, -1)])
        for wx in (-45, 45):
            for s in (1, -1):
                wheel(n, wx, s * 37.5, 14.8, 12)
        if isb:  # 지붕 경광등
            n.add(box(9, 40, 2.4, pd, 0.8).move(-16, 0, 67.4))
            b = part('beacon', n, (-16, 0, 70.4), 'beacon')
            b.add(*[box(7, 16, 4, mat('#FF9D3F', 0, 0.25, '#FF7A1A', 2.2), 1.4).move(0, s * 10, 0) for s in (1, -1)], box(7.4, 3.4, 4.2, M_('chrome'), 0.8))
    return make


car('car-earth', '#2368D8', '#F4F6FA', False)
car('car-isb', '#1C1F27', '#D56A26', True)


@model('truck-cab', reach=34)
def truck_cab(n):
    """트럭 머리(짐칸 앞에 붙인다). 원점: 짐칸 앞 끝 바닥, 폭 90"""
    p, d = mat('#D08A1E', 0.35, 0.35), M_('dark')
    prof = [(4, 26, 92, 41), (6, 24, 98, 43), (40, 24, 101, 43.4), (58, 24, 99, 43), (68, 24, 84, 42), (74, 25, 62, 41.4), (76, 28, 52, 40)]
    n.add(loft([ring((x, 0, (a + b) / 2), hw, (b - a) / 2, 32, (0, 1, 0), (0, 0, 1), 5) for x, a, b, hw in prof], p))
    n.add(prism([(-36, 60), (36, 60), (33, 90), (-33, 90)], 3, M_('glass'), 1.2, 2, 'yz').rot('Y', -21, (0, 0, 60)).move(77.4, 0, 0))
    n.add(*[tube([(79.8, y, 62), (73.8, y + 14, 78)], 0.7, M_('black'), 6) for y in (-22, 4)])
    for s in (1, -1):
        n.add(prism([(24, 60), (62, 60), (55, 88), (26, 90)], 1.6, M_('glass'), 0.6, 1).move(0, s * 43.4, 0), box(0.9, 1.6, 60, d, 0.2).move(22, s * 43.6, 60), box(8, 1.8, 1.6, M_('chrome'), 0.5).move(28, s * 44.4, 54))
        n.add(tube([(64, s * 43, 84), (70, s * 51, 84), (70, s * 51, 66)], 1, d, 6), box(3, 7, 17, d, 1.4).move(70, s * 52, 74), box(12, 5, 5, d, 1.4).move(74, s * 34, 27))
        n.add(box(5, 14, 7, M_('black'), 1.6).move(76, s * 31, 40), box(5, 11, 4.6, M_('lamp'), 1.4).move(77, s * 31, 40), box(16, 6, 3, d, 0.8).move(42, s * 43, 26), box(16, 6, 3, d, 0.8).move(42, s * 41, 36))
        n.add(tube([(1, s * 34, 40), (1, s * 34, 110), (-2, s * 34, 116)], 3.2, M_('chrome'), 12))
    n.add(box(6, 84, 13, d, 2.4).move(75, 0, 22), *[box(2, 40, 1.6, M_('chrome'), 0.4).move(77.4, 0, 36 + i * 3.6) for i in range(4)])
    n.add(box(30, 66, 11, p, 4, 3, (0.7, 0.92)).move(28, 0, 105), *[box(4, 7, 3.4, M_('glow'), 1).move(60, y, 101.6) for y in (-26, 0, 26)])
    n.add(box(72, 60, 12, d, 2).move(38, 0, 20))
    for s in (1, -1):
        wheel(n, 44, s * 38, 17, 14, spokes=8)


@model('truck-bed', reach=30)
def truck_bed(n):
    """짐칸 한 칸(길이 60, 폭 90). 이어 붙여 길이를 맞춘다"""
    d, wood = M_('dark'), mat('#7B5E3C', 0, 0.85)
    n.add(box(60, 88, 5, mat('#4A4F5A', 0.5, 0.5), 0.6, 1).move(0, 0, 33), *[box(59.4, 12.6, 2, wood, 0.5, 1).move(0, -36 + i * 14.4, 36.6) for i in range(6)])
    for s in (1, -1):
        n.add(box(60, 3, 9, mat('#D08A1E', 0.35, 0.4), 0.8, 1).move(0, s * 44.5, 34), box(60, 7, 11, d, 1, 1).move(0, s * 17, 25), box(5, 2.4, 3, M_('glow'), 0.6).move(20, s * 46, 34))
    n.add(box(6, 80, 6, d, 1).move(0, 0, 27))


@model('truck-axle', reach=20)
def truck_axle(n):
    n.add(cyl(3.4, 70, M_('dark'), 12, 'y').move(0, 0, 17), ball(8, M_('dark')).move(0, 0, 17))
    for s in (1, -1):
        n.add(box(44, 14, 1.8, M_('black'), 0.6).move(0, s * 38, 36 - 1), box(1.4, 14, 14, M_('rubber'), 0.4).move(-21, s * 38, 24))
        wheel(n, 0, s * 38, 17, 14, spokes=8)


@model('tank', reach=40)
def tank(n):
    ol, od, tr = mat('#5D6B41', 0.15, 0.72), mat('#454F31', 0.15, 0.75), M_('rubber')
    steel = M_('gun')
    hull = prism([(-104, 30), (-112, 50), (-104, 62), (62, 62), (112, 44), (104, 28), (80, 20), (-88, 20)], 70, ol, 2.2, 2, maxlen=34)
    n.add(hull, prism([(-108, 52), (-106, 63), (66, 63), (104, 50), (104, 46)], 122, ol, 1.8, 2, maxlen=34))
    for s in (1, -1):
        # 무한궤도: 둘레를 따라 놓인 마디
        path = []
        for k in range(120):
            u = k / 120
            path.append(_track(u))
        loop = [(x, z) for x, z in path]
        n.add(prism([(x * 0.985, 20 + (z - 20) * 0.9) for x, z in loop], 20, mat('#101113', 0.2, 0.9), 0).move(0, s * 48, 0))
        for k in range(54):
            (x0, z0), (x1, z1) = _track(k / 54), _track((k + 0.02) / 54)
            a = math.degrees(math.atan2(z1 - z0, x1 - x0))
            n.add(box(7.4, 25, 3.2, tr, 0.6, 1).rot('Y', -a).move(x0, s * 48, z0))
        for i in range(6):
            x = -72 + i * 29
            n.add(lathe([(-4, 11), (4, 11), (4, 8.4), (1.6, 7.6), (1.6, 3.4), (5, 3), (5, 0.1)] if s > 0 else [(4, 11), (-4, 11), (-4, 8.4), (-1.6, 7.6), (-1.6, 3.4), (-5, 3), (-5, 0.1)], od, 22, 'y').move(x, s * 57, 14))
        for x in (-103, 101):
            n.add(cyl(11, 9, od, 14, 'y', 1).move(x, s * 57, 24), cyl(4, 11, steel, 10, 'y').move(x, s * 57, 24))
        for i in range(5):  # 옆 장갑판
            n.add(box(38, 3, 22, ol, 1).move(-84 + i * 40, s * 62, 46), *[cyl(1, 4, od, 8, 'y', 0.3).move(-84 + i * 40 + dx, s * 62.4, 52) for dx in (-15, 15)])
        n.add(box(9, 9, 7, M_('black'), 1.4).move(97, s * 44, 54), cyl(3.4, 3, M_('lamp'), 14, 'x').move(102, s * 44, 54), box(5, 8, 4, M_('tail'), 0.8).move(-112, s * 44, 56))
        n.add(box(44, 14, 12, od, 1.6).move(-70, s * 52, 69), cyl(7, 30, mat('#6A4A2A', 0, 0.8), 14, 'x', 1).move(-22, s * 54, 70))
    n.add(*[box(24, 1.6, 1.8, od, 0.4).move(-84, -18 + i * 6, 64) for i in range(7)], tube([(-112, -24, 50), (-124, -24, 52), (-128, -24, 58)], 4.4, steel, 12), tube([(-112, 24, 50), (-124, 24, 52), (-128, 24, 58)], 4.4, steel, 12))
    n.add(box(34, 26, 3, od, 1).rot('Y', 21).move(76, 0, 58.4))
    star = prism([(math.cos(math.pi / 2 + k * math.pi / 5) * (13 if k % 2 == 0 else 5.2), math.sin(math.pi / 2 + k * math.pi / 5) * (13 if k % 2 == 0 else 5.2)) for k in range(10)], 0.9, mat('#D8432F', 0, 0.5, '#7A1810', 0.5), 0, 1, 'xy')
    n.add(star.copy().move(-52, 0, 63.8))
    # 포탑: 각진 장갑, 앞뒤(게임 ±Z)로 난 포신 두 개
    t = part('turret', n, (-4, 0, 62), 'turret')
    t.add(cyl(37, 5, steel, 36, 'z').move(0, 0, 2))
    t.add(loft([ring((0, 0, z), a, b, 32, p=3.0) for z, a, b in [(4, 40, 42), (8, 44, 46), (20, 41, 42), (28, 33, 33), (30, 30, 30)]], ol))
    for s in (1, -1):
        t.add(box(26, 14, 18, od, 3, 2).move(0, s * 44, 15))
        t.add(lathe([(0, 6.4), (24, 6.4), (24.2, 5.2), (56, 4.8), (56.2, 6.6), (66, 6.6), (66.2, 4.8), (82, 4.5), (82.2, 7), (94, 7), (94, 4), (84, 4)] if s > 0 else [(0, 6.4), (-24, 6.4), (-24.2, 5.2), (-56, 4.8), (-56.2, 6.6), (-66, 6.6), (-66.2, 4.8), (-82, 4.5), (-82.2, 7), (-94, 7), (-94, 4), (-84, 4)], steel, 20, 'y', (True, True)).move(0, s * 46, 16))
        t.add(*[cyl(2.6, 9, steel, 10, 'z').rot('X', -s * 30).move(-30 + i * 6.4, s * 40, 25) for i in range(3)])
    t.add(cyl(13, 6, od, 24, 'z', 1.4).move(-10, 12, 32), cyl(10, 5, od, 22, 'z', 1.2).move(8, -14, 32), torus(9, 1.1, steel, 'z', 18, 6).move(-10, 12, 36))
    t.add(box(8, 5, 6, steel, 1).move(14, 12, 34), box(1, 4, 3, mat('#5FB6E8', 0.2, 0.1, '#2A7AA8', 0.8), 0.3).move(18, 12, 34.6), tube([(-26, -18, 30), (-28, -19, 62), (-34, -20, 88)], [0.9, 0.7, 0.4], M_('black'), 6))
    t.add(box(12, 44, 14, od, 1.4).move(-44, 0, 16), tube([(-10, 22, 36), (-4, 22, 42), (18, 22, 42)], 1.6, steel, 8), star.copy().scale(0.75).rot('Z', 90).move(12, 2, 31.2))


def _track(u):
    """궤도 둘레(길이 비율 u → x, z)"""
    L, r1, r2 = 176, 14, 10
    segs = [L, math.pi * 13, L + 28, math.pi * 13]
    d = u * sum(segs)
    if d < segs[0]:
        return -88 + d, 1.8
    d -= segs[0]
    if d < segs[1]:
        a = -math.pi / 2 + d / segs[1] * math.pi
        k = (math.sin(a) + 1) / 2
        return 88 + 14 * k + math.cos(a) * 12, 1.8 + 34 * k
    d -= segs[1]
    if d < segs[2]:
        return 102 - d, 35.8
    d -= segs[2]
    a = math.pi / 2 + d / segs[3] * math.pi
    k = (math.sin(a) + 1) / 2
    return -88 - 14 * k + math.cos(a) * 12, 1.8 + 34 * k


@model('ship', reach=60)
def ship(n):
    hullm, red, deck, wh = mat('#33465E', 0.35, 0.5), mat('#8E2F2A', 0.2, 0.7), mat('#8D7550', 0, 0.85), mat('#DDE2E9', 0.1, 0.45)
    st = [(-232, 34, 54), (-226, 44, 60), (-170, 56, 66), (-60, 62, 70), (60, 62, 70), (140, 50, 60), (190, 30, 42), (222, 12, 22), (244, 4, 9), (256, 0.6, 1.2)]
    rows, low = [], []
    for x, half, top in st:
        k = max(0, (x - 100) / 138)
        z1 = 20 + 14 * k ** 2
        sec = [(top, z1), (half + (top - half) * 0.4, -14 + 8 * k), (half * 0.86, -40 + 6 * k), (half * 0.4, -62 + 16 * k), (0.4, -66 + 20 * k)]
        line = sec + [(-a, b) for a, b in sec[::-1]]
        rows.append([np.array([x + 6 * (b - z1) / 60 * -k, a, b]) for a, b in line])
    n.add(loft(rows, hullm))
    n.add(loft([[np.array([q[0], q[1] * 1.012, min(q[2], -34)]) for q in r] for r in rows], red))
    dpoly = [(x, t - 3) for x, h, t in st] + [(x, -(t - 3)) for x, h, t in st[::-1]]
    n.add(prism(dpoly, 3, deck, 0, 1, 'xy', maxlen=60).deform(lambda x, y, z: (x, y, z + 20 + 14 * max(0, (x - 100) / 138) ** 2)))
    for s in (1, -1):  # 난간
        pts = [(x, s * (t - 4), 38 + 14 * max(0, (x - 100) / 138) ** 2) for x, h, t in st]
        n.add(tube(pts, 1.3, wh, 6), tube([(a, b, c - 8) for a, b, c in pts], 0.8, wh, 6))
        for i in range(24):
            x = -224 + i * 19
            t = np.interp(x, [q[0] for q in st], [q[2] for q in st]) - 4
            n.add(cyl(1.0, 20, wh, 6, 'z', 0.2).move(x, s * t, 29 + 14 * max(0, (x - 100) / 138) ** 2))
        n.add(torus(8, 2.6, mat('#FF6A3A', 0, 0.6), 'y', 20, 8).move(-70, s * 43, 66))
    # 선교(조타실)·굴뚝·돛대
    n.add(box(130, 84, 36, wh, 3).move(-80, 0, 40), box(96, 70, 30, wh, 3).move(-84, 0, 72), box(104, 78, 4, red, 1.4).move(-82, 0, 89), box(64, 58, 24, wh, 3).move(-76, 0, 102), box(74, 68, 5, red, 1.6).move(-74, 0, 116))
    for z, hx, hy, k in ((76, -35.6, 0, 7), ):
        n.add(*[box(1.4, 7.4, 10, M_('glass'), 0.6).move(hx, -27 + i * 9, z) for i in range(k)])
    n.add(*[box(1.4, 9, 12, M_('glass'), 0.6).move(-43.8, -22 + i * 11, 103) for i in range(5)])
    for s in (1, -1):
        n.add(*[box(9, 1.4, 10, mat('#FFE6A0', 0, 0.4, '#FFB84A', 1.2) if i % 2 else M_('glass'), 0.6).move(-122 + i * 15, s * 35.4, 76) for i in range(6)], *[box(10, 1.4, 11, M_('glass'), 0.6).move(-100 + i * 14, s * 29.4, 103) for i in range(4)])
        n.add(*[cyl(4, 1.6, M_('glass'), 16, 'y', 0.3).move(-132 + i * 20, s * 42.4, 42) for i in range(6)])
    n.add(lathe([(118, 15), (160, 13), (161, 15), (166, 15), (166, 12), (150, 11)], red, 26, 'z').scale(1.25, 1, 1).move(-104 + 24, 0, 0), lathe([(140, 14.6), (150, 14.2)], M_('white'), 26, 'z', (False, False)).scale(1.26, 1.01, 1).move(-80, 0, 0))
    n.add(cyl(2.4, 90, M_('steel'), 10, 'z', r2=1.4).move(-52, 0, 160), tube([(-52, -22, 176), (-52, 22, 176)], 1.2, M_('steel'), 6), box(4, 26, 5, M_('white'), 1).move(-50, 0, 190), ball(3.6, M_('tail')).move(-52, 0, 207), ball(9, M_('white')).move(-96, 20, 124))
    # 앞 갑판 대포(위아래 진영 쪽으로 두 문)
    g = M_('gun')
    n.add(cyl(27, 10, g, 28, 'z', 1.6).move(92, 0, 26), loft([ring((92, 0, z), a, b, 28, p=3.2) for z, a, b in [(30, 24, 30), (36, 27, 34), (50, 24, 30), (56, 17, 20)]], mat('#5A6474', 0.5, 0.45)))
    for s in (1, -1):
        n.add(cyl(8, 62, g, 18, 'y', 1, 6.6).scale(1, s, 1).move(92, s * 56, 46), cyl(9.6, 14, g, 18, 'y', 1.2).move(92, s * 88, 46), cyl(6, 1, M_('black'), 16, 'y', 0).move(92, s * 95.2, 46))
    n.add(*[cyl(5, 7, g, 14, 'z').move(170, y, 28) for y in (-14, 14)], *[box(26, 26, 20, mat(c, 0.1, 0.7), 2).move(20 + i * 30, (-1) ** i * 24, 31) for i, c in enumerate(('#8A6A3A', '#6D7F4A'))], tube([(198, 0, 34), (214, 0, 38), (232, 0, 34)], 2, g, 8))


def rotor(parent, z, R, blades=4, w=13):
    r = part('rotor', parent, (0, 0, z), 'rotor')
    b, tip = mat('#1A1C21', 0.2, 0.55), M_('yellow')
    for i in range(blades):
        sec = [(8, 3.4), (22, 3.2), (26, w / 2), (R - 14, w / 2), (R, w / 2 - 0.6)]
        r.add(loft([ring((x, 0, -0.00006 * x * x * 2), hw, 0.9, 10, (0, 1, 0), (0, 0, 1)) for x, hw in sec], b).rot('Z', 360 / blades * i), box(11, w + 0.4, 2.2, tip, 0.6).move(R - 8, 0, -1.2).rot('Z', 360 / blades * i))
        r.add(box(16, 5, 4, M_('gun'), 1).move(12, 0, 0).rot('Z', 360 / blades * i))
    r.add(lathe([(-8, 5), (-3, 9), (3, 9), (7, 5), (9, 1)], M_('gun'), 18, 'z'))
    return r


def heli(name, paint, dark, gunship):
    @model(name, reach=40)
    def make(n):
        p, d, gl = mat(paint, 0.3, 0.45), mat(dark, 0.4, 0.5), M_('glass')
        st = [(76, 2, 3, -14), (70, 13, 13, -12), (56, 24, 24, -8), (36, 33, 33, -3), (8, 38, 38, 1), (-24, 37, 37, 2), (-50, 28, 28, 6), (-70, 17, 17, 9), (-120, 11, 10, 11), (-196, 6, 6, 15), (-204, 3, 3, 16)]
        body = loft([ring((x, 0, z), a, b, 32, (0, 1, 0), (0, 0, 1), 2.4) for x, a, b, z in st], p)
        n.add(body)
        t = bvh_of([body])
        # 앞 유리(넓은 곡면 유리와 창틀)
        n.add(decal(t, smooth([(-30, -6), (-31, 16), (-22, 29), (0, 33), (22, 29), (31, 16), (30, -6), (14, -12), (-14, -12)], 1), gl, 0.8, 4))
        n.add(decal(t, [(-1, -12), (1, -12), (1, 33), (-1, 33)], p, 1.6, 4), decal(t, [(-31, 3), (31, 3), (31, 5.4), (-31, 5.4)], p, 1.6, 4), decal(t, ellipse(0, -21, 12, 4.4), gl, 0.7, 3))
        for s in (1, -1):
            n.add(decal(t, smooth([(-22, 5), (16, 5), (14, 25), (-20, 25)], 1), gl, 0.6, 4, 'y', s), decal(t, [(-28, -22), (-27, -22), (-27, 30), (-28, 30)], d, 0.4, 4, 'y', s), decal(t, [(20, -22), (21, -22), (21, 28), (20, 28)], d, 0.4, 4, 'y', s))
            n.add(decal(t, [(-34, -4), (30, -4), (30, -8), (-34, -8)], mat('#D56A26' if gunship else '#E8D9A0', 0.1, 0.5), 0.5, 4, 'y', s), box(7, 1.4, 1.6, M_('chrome'), 0.4).move(-20, s * 39.4, -1))
            # 스키드
            n.add(tube([(-52, s * 34, -46), (34, s * 34, -46), (50, s * 34, -43), (58, s * 34, -36)], 2.4, d, 8), tube([(22, s * 14, -30), (22, s * 30, -36), (22, s * 34, -46)], 1.9, d, 8), tube([(-32, s * 14, -28), (-32, s * 30, -36), (-32, s * 34, -46)], 1.9, d, 8))
            n.add(box(26, 34, 2.4, d, 0.8, 1, (0.7, 0.9)).move(-166, s * 20, 16))
        # 엔진 덮개·배기구·꼬리날개·꼬리 회전날개
        n.add(loft([ring((x, 0, z), a, b, 26, (0, 1, 0), (0, 0, 1), 3) for x, a, b, z in [(34, 8, 3, 36), (26, 19, 9, 37), (-10, 22, 12, 38), (-44, 18, 9, 34), (-62, 9, 4, 28)]], d), cyl(5, 16, M_('gun'), 14, 'z').move(0, 0, 52))
        for s in (1, -1):
            n.add(tube([(-34, s * 16, 40), (-52, s * 20, 40), (-60, s * 24, 42)], [6.4, 6.4, 7], M_('gun'), 14), cyl(4, 6, M_('black'), 12, 'x', 0).move(-61, s * 24.4, 42.2), cyl(6.6, 3, M_('black'), 16, 'x', 0.5).move(28, s * 11, 40))
        n.add(prism([(-206, 16), (-178, 16), (-196, 58), (-214, 58)], 4, p, 1.2), prism([(-204, 12), (-184, 12), (-196, -10), (-206, -10)], 3.4, p, 1), prism([(-212.6, 46), (-190.6, 46), (-194.8, 56), (-213.6, 56)], 4.4, mat('#D56A26' if gunship else '#D8433A', 0.1, 0.5), 0.8))
        n.add(cyl(4, 9, M_('gun'), 12, 'y').move(-200, 6, 28), *[box(3.4, 1.2, 42, mat('#1A1C21', 0.2, 0.55), 0.4).rot('Y', 90 * i + 20).move(-200, 10.4, 28) for i in range(2)])
        n.add(ball(3, M_('tail')).move(-6, 0, -39), ball(2.6, mat('#FFFFFF', 0, 0.3, '#FFFFFF', 2)).move(-214, 0, 40))
        if gunship:
            for s in (1, -1):
                n.add(prism([(-22, -3), (18, -3), (12, 3), (-18, 3)], 56, p, 1.4).move(0, s * 62, -8), box(30, 8, 3, d, 1).move(-2, s * 66, -14))
                n.add(cyl(9.4, 40, d, 20, 'x', 1.6).move(0, s * 66, -24), *[cyl(2.2, 1.4, M_('black'), 8, 'x', 0).move(20.4, s * 66 + 5.4 * math.cos(a), -24 + 5.4 * math.sin(a)) for a in [k * TAU / 6 for k in range(6)]], cyl(2.2, 1.4, M_('black'), 8, 'x', 0).move(20.4, s * 66, -24))
                n.add(box(26, 9, 9, d, 1.4).move(0, s * 87, -12), *[cyl(1.5, 46, M_('gun'), 8, 'x', 0.3).move(28, s * 87 + 3 * math.cos(a), -12 + 3 * math.sin(a)) for a in [k * TAU / 5 for k in range(5)]], cyl(5, 3, M_('gun'), 14, 'x').move(46, s * 87, -12))
                n.add(ball(4, M_('tail') if s > 0 else mat('#3FE07A', 0, 0.3, '#20C060', 2)).move(-6, s * 94, -6))
            n.add(ball(9, d, n=18, m=10).move(56, 0, -30), cyl(1.8, 26, M_('gun'), 10, 'x').move(72, 0, -32), ball(4, mat('#FF3B30', 0, 0.2, '#FF2A1A', 1.6)).move(62, 5, -28))
        rotor(n, 60, 118)
    return make


heli('heli', '#5E7E48', '#33402B', False)
heli('heli-gunship', '#666E7E', '#2B2F38', True)


@model('isb-saucer', reach=44)
def isb_saucer(n):
    hull, dark, plate, org = mat('#4C525C', 0.6, 0.42), mat('#23262D', 0.6, 0.42), mat('#717883', 0.55, 0.42), mat('#DA6A22', 0.3, 0.42)
    glow, red = M_('glow'), M_('tail')
    disc = [lathe([(-26, 40), (-24, 66), (-16, 84), (-7, 114), (-3, 121)], dark, 56, 'z', (True, False)), lathe([(-3, 121), (-1, 124), (3, 124), (5, 121)], org, 56, 'z', (False, False)),
            lathe([(5, 121), (9, 108), (9.4, 107), (10.6, 104), (17, 74), (17.6, 72), (18.8, 70), (22, 44), (24, 38), (20, 34), (14, 32)], hull, 56, 'z', (False, True))]
    n.add(*[p.scale(1, 1.15, 1) for p in disc])
    t = bvh_of(disc)
    for i in range(12):  # 방사형 장갑판 줄
        a = TAU * i / 12 + 0.13
        n.add(tube([(math.cos(a) * r, math.sin(a) * r * 1.15, z) for r, z in ((46, 21.8), (72, 18), (105, 10.2), (120, 5.4))], 1.0, dark, 6))
    for i in range(24):
        a = TAU * (i + 0.5) / 24
        n.add(box(4, 7, 2.4, glow if i % 2 else red, 0.7).rot('Z', math.degrees(a)).move(math.cos(a) * 124, math.sin(a) * 142.6, 1))
    for s in (1, -1):
        n.add(decal(t, [(54, s * 18), (62, s * 28), (-34, s * 84), (-48, s * 78)], org, 1.4, 5, 'z', 1), decal(t, [(-22, s * 90), (8, s * 76), (22, s * 88), (-8, s * 104)], plate, 2.2, 5, 'z', 1), decal(t, [(-92, s * 20), (-60, s * 16), (-52, s * 40), (-84, s * 54)], plate, 2.2, 5, 'z', 1))
        # 앞 아래 볼 포탑(쌍 포신)
        n.add(ball(17, plate, n=22, m=14).move(98, s * 36, -26), torus(17.4, 2, dark, 'z', 26, 8).move(98, s * 36, -20), box(14, 26, 9, dark, 2).move(106, s * 36, -27))
        for dy in (-6, 6):
            n.add(lathe([(0, 3), (26, 2.6), (26.2, 3.6), (30, 3.6), (30.2, 2.2), (42, 2.2), (42.2, 3.8), (50, 3.8), (50, 2), (46, 2)], M_('gun'), 14, 'x').move(108, s * 36 + dy, -27))
        # 날개 팔과 고리 엔진
        n.add(loft([ring((-8, s * y, z), a, b, 18, (1, 0, 0), (0, 0, 1), 3) for y, a, b, z in [(128, 24, 6, 0), (142, 17, 6, 0), (154, 13, 5, 0)]], dark))
        n.add(torus(25, 4.6, plate, 'x', 36, 12, rt=11).move(-10, s * 178, 0), torus(25, 5, org, 'x', 36, 8, rt=2).move(2, s * 178, 0), cyl(8, 36, dark, 18, 'x', 3).move(-14, s * 178, 0), lathe([(-46, 2), (-34, 7), (-31, 7.4)], glow, 16, 'x', (True, False)).move(0, s * 178, 0))
        n.add(*[box(4, 2.2, 22, dark, 0.6).move(-18, 0, 13).rot('X', k * 90 + 45).move(0, s * 178, 0) for k in range(4)])
        f = part('fan', n, (4, s * 178, 0), 'fans')
        f.add(ball(6, plate, (1.3, 1, 1), 14, 8), *[box(1.6, 7, 17, M_('steel'), 0.5, 1).rot('Z', 28).move(0, 0, 13).rot('X', k * 45) for k in range(8)])
        for k in range(3):  # 로켓 랙
            y = s * (52 + k * 14)
            n.add(cyl(6, 38, dark, 16, 'x', 1).move(-6 + k * 2, y, -27), lathe([(13, 5), (22, 3.4), (27, 0.2)], org, 14, 'x').move(-6 + k * 2 + 5, y, -27), box(16, 3, 9, plate, 0.8).move(-6, y, -19))
    # 조종석: 각진 쐐기와 붉은 눈
    n.add(prism([(34, -22), (34, 6), (96, 3), (126, -10), (118, -24), (70, -38), (44, -36)], 42, plate, 4, 2, maxlen=22), prism([(54, 2), (60, 13), (92, 9), (112, -4)], 26, dark, 3, 2))
    for s in (1, -1):
        n.add(prism([(-9, -3), (9, 0.6), (9, 4), (-9, 1.6)], 3, mat('#FF4A30', 0, 0.2, '#FF2A1A', 3), 0.6, 1, 'yz').scale(1, s, 1).move(121, s * 12, -14))
        n.add(tube([(50, s * 21, -8), (90, s * 21.6, -10), (116, s * 19, -16)], 1.4, org, 6))
    # 반응로(돈다)
    n.add(cyl(34, 6, dark, 36, 'z', 1.4).move(0, 0, 23), torus(35, 2.6, plate, 'z', 40, 8).move(0, 0, 25.6))
    r = part('reactor', n, (0, 0, 28), 'reactor')
    r.add(torus(25, 4, glow, 'z', 40, 10, rt=3), ball(9, glow, (1, 1, 0.6)), *[box(20, 4, 3, plate, 0.8).move(14, 0, 0).rot('Z', k * 60) for k in range(6)])
    n.add(ball(5, mat('#FFFFFF', 0, 0.3, '#FFFFFF', 2)).move(-124, 0, 4))


@model('jet', reach=30)
def jet(n):
    g, d, gl = mat('#8E98A8', 0.55, 0.38), mat('#5B6472', 0.55, 0.42), mat('#C98A2A', 0.8, 0.12)
    st = [(160, 0.4, 0.4, -1), (140, 4.6, 4, -0.6), (112, 9.4, 8, 0), (80, 12.4, 11.6, 1), (40, 16, 12.6, 1), (0, 20, 12.6, 1), (-50, 20, 12, 1), (-96, 17, 10.4, 1), (-112, 15, 9.6, 1)]
    n.add(loft([ring((x, 0, z), a, b, 28, (0, 1, 0), (0, 0, 1), 2.5) for x, a, b, z in st], g))
    n.add(loft([ring((x, 0, z), a, b, 20, (0, 1, 0), (0, 0, 1)) for x, a, b, z in [(98, 1, 1, 8), (90, 5, 5, 11), (74, 6.6, 8, 13), (54, 6, 7, 13.4), (36, 2.6, 2, 13)]], gl), tube([(74, -6.6, 13), (74, 0, 21.4), (74, 6.6, 13)], 0.8, d, 6))
    for s in (1, -1):
        n.add(box(46, 11, 15, d, 2.4, 2, (0.9, 1)).move(24, s * 21, -1), box(2, 8, 11, M_('black'), 0.6).move(47, s * 21, -1))
        w = prism([(30, 12), (-34, 108), (-58, 110), (-72, 106), (-66, 12)], 4, g, 1.4, 2, 'xy', maxlen=30)
        n.add(w.scale(1, s, 1).move(0, 0, 1), prism([(-34, 107), (-10, 109), (-66, 111), (-66, 107)], 3, M_('gun'), 0.6, 1, 'xy').scale(1, s, 1).move(0, 0, 1))
        n.add(prism([(-86, 14), (-122, 50), (-138, 50), (-126, 14)], 3, g, 1, 2, 'xy').scale(1, s, 1).move(0, 0, 0))
        n.add(prism([(-60, 10), (-94, 10), (-116, 52), (-98, 52)], 3, g, 1).rot('X', -s * 16, (0, 0, 10)).move(0, s * 13, 0), prism([(-108, 44), (-90, 44), (-98, 52), (-112, 52)], 3.4, mat('#D8433A', 0.2, 0.5), 0.8).rot('X', -s * 16, (0, 0, 10)).move(0, s * 13, 0))
        n.add(lathe([(-134, 7.6), (-128, 9.6), (-108, 10)], M_('gun'), 22, 'x', (False, False)).move(0, s * 9.4, 0.6), lathe([(-122, 7.4), (-121.9, 0.1)], M_('glow'), 20, 'x', (False, True)).move(0, s * 9.4, 0.6))
        for y, x in ((42, -8), (66, -22)):
            n.add(lathe([(-22, 2.4), (-20, 3), (14, 3), (22, 1.6), (25, 0.2)], M_('white'), 14, 'x').move(x, s * y, -8), box(16, 1.6, 5, d, 0.5).move(x, s * y, -3), *[box(6, 0.8, 11, d, 0.2).move(x - 18, s * y, -8).rot('X', k * 90, (0, s * y, -8)) for k in range(2)])
        n.add(ball(2, M_('tail') if s > 0 else mat('#3FE07A', 0, 0.3, '#20C060', 2)).move(-46, s * 110, 1))
    f = part('flame', n, (-132, 0, 0.6), 'flame')
    f.add(*[lathe([(-54, 0.2), (-30, 3.6), (-8, 6), (0, 6.4)], mat('#FFB23F', 0, 0.5, '#FF9A2A', 3, 0.8), 14, 'x', (True, False)).move(0, s * 9.4, 0) for s in (1, -1)])


@model('lightning', reach=36)
def lightning(n):
    """라이트닝: 엔진 붐 두 개와 가운데 짧은 조종석(P-38식 쌍동기)"""
    si, bl, d = mat('#C3CAD4', 0.75, 0.28), mat('#2A6FD0', 0.45, 0.32), M_('dark')
    # 주날개(끝으로 갈수록 좁고 살짝 들린다)
    for s in (1, -1):
        rows = []
        for y, c, x, z, th in [(0, 46, 14, 0, 4.6), (60, 42, 13, 1.6, 4.2), (110, 32, 11, 4, 3), (146, 21, 8, 6.4, 2), (160, 10, 5, 7.4, 1.2), (164, 3, 3, 7.7, 0.6)]:
            rows.append([np.array([x + c * (0.5 * math.cos(a) - 0.02), s * y, z + th * math.sin(a) * (1 if math.sin(a) > 0 else 0.6) * (0.55 + 0.45 * math.cos(a))]) for a in [TAU * i / 22 for i in range(22)]])
        n.add(loft(rows, si))
        n.add(loft([[np.array([q[0], s * yy, q[2] + 0.55]) for q in rows[2]] for yy in (112, 124)], bl, (False, False)))
        # 엔진 붐
        y = s * 60
        n.add(loft([ring((x, y, z), a, b, 26, (0, 1, 0), (0, 0, 1), 2.2) for x, a, b, z in [(82, 5.6, 5.6, 1), (78, 9, 9.4, 0.6), (60, 11.4, 12.6, 0), (30, 11.6, 13, 0), (-10, 9.6, 10.6, 1), (-60, 6.8, 7.6, 2), (-120, 4.6, 5.4, 4), (-150, 3, 3.6, 5), (-156, 1, 1.2, 5)]], si))
        n.add(loft([ring((x, y, z), a, b, 26, (0, 1, 0), (0, 0, 1), 2.2) for x, a, b, z in [(77, 9.5, 9.9, 0.6), (70, 10.8, 11.8, 0.3)]], bl, (False, False)), box(26, 11, 5, bl, 2).move(24, y, 13), box(20, 10, 7, d, 2).move(50, y, -12), cyl(5, 9, M_('gun'), 16, 'z', 1).move(-6, y, 11))
        n.add(*[tube([(60 - i * 7, y + s * 10, 5), (56 - i * 7, y + s * 14, 4)], 1.7, M_('gun'), 8) for i in range(4)])
        # 꼬리 수직날개
        n.add(prism([(x, z) for x, z in smooth([(-122, -10), (-126, 20), (-138, 34), (-152, 32), (-158, 8), (-148, -12)], 2)], 3.4, si, 1.2).move(0, y, 6), prism(smooth([(-128, 24), (-138, 34), (-152, 32), (-154, 24)], 1), 3.8, bl, 1).move(0, y, 6))
        p = part('prop', n, (86, y, 1), 'props')
        p.add(lathe([(-3, 5.6), (4, 5), (11, 2.6), (15, 0.2)], bl, 20, 'x'), *[loft([ring((0, 0, z), 1.4 * k, 4.4 * k, 10) for z, k in [(3, 0.6), (12, 1.1), (26, 1), (37, 0.7), (40, 0.3)]], mat('#23262C', 0.3, 0.5)).rot('Z', 30).rot('X', a) for a in (0, 120, 240)], *[box(1.4, 6, 5, M_('yellow'), 0.4).rot('Z', 30).move(0, 0, 36).rot('X', a) for a in (0, 120, 240)])
        n.add(ball(2.4, M_('tail') if s > 0 else mat('#3FE07A', 0, 0.3, '#20C060', 2)).move(4, s * 163, 8))
    n.add(prism([(-132, -66), (-152, -66), (-152, 66), (-132, 66)], 3, si, 1.2, 2, 'xy', maxlen=40).move(0, 0, 14))
    # 가운데 조종석 몸통, 물방울 유리, 기관포
    n.add(loft([ring((x, 0, z), a, b, 28, (0, 1, 0), (0, 0, 1), 2.2) for x, a, b, z in [(92, 1, 1, 1), (88, 5, 5, 1.4), (74, 10, 10, 2.4), (44, 13.4, 14, 4), (10, 13.4, 15, 4.6), (-24, 9, 10, 4), (-48, 2, 2.6, 4)]], si))
    n.add(loft([ring((x, 0, z), a, b, 22, (0, 1, 0), (0, 0, 1)) for x, a, b, z in [(52, 1, 0.6, 15), (44, 7, 6.6, 17), (28, 8.8, 10.4, 18), (10, 8, 8.6, 18), (-10, 2, 1.4, 17)]], M_('glass')), *[tube([(x, -w, 17), (x - 1, 0, 17 + h), (x, w, 17)], 0.7, si, 6) for x, w, h in ((40, 8, 8.8), (20, 9, 10.4))])
    n.add(*[cyl(1.2, 16, M_('gun'), 8, 'x', 0.3).move(92, y, z) for y, z in ((-4, 4), (4, 4), (-5, -0.6), (5, -0.6))], cyl(1.8, 20, M_('gun'), 10, 'x', 0.3).move(94, 0, 1.4))
    n.add(ball(1, bl, (12, 0.8, 3.4), 16, 8).move(56, 12.6, 3), ball(1, bl, (12, 0.8, 3.4), 16, 8).move(56, -12.6, 3))
    f = part('boost', n, (-154, 0, 5), 'boost')
    f.add(*[lathe([(-60, 0.2), (-34, 4), (-10, 6.4), (2, 5)], mat('#5AAAFF', 0, 0.5, '#4A9AFF', 3, 0.8), 14, 'x').move(0, s * 60, 0) for s in (1, -1)])


@model('deathstar', reach=110)
def deathstar(n):
    hull, dk, red, pl = mat('#666E7E', 0.5, 0.45), mat('#262A32', 0.6, 0.45), mat('#B3271F', 0.2, 0.45, '#5A0A0A', 0.7), mat('#7E8796', 0.5, 0.4)
    L = 468
    prof = [(-L, 6), (-440, 44), (-390, 78), (-300, 116), (-180, 142), (-40, 153), (120, 150), (250, 128), (350, 94), (420, 56), (456, 24), (L, 3)]
    rows = []
    for x, r in prof:
        rows.append([q * np.array([1, 1 + 0.018 * (i % 4 == 0), 1 + 0.018 * (i % 4 == 0)]) for i, q in enumerate(ring((x, 0, 0), r * 1.12, r * 0.95, 64, (0, 1, 0), (0, 0, 1)))])
    n.add(loft(rows, hull))
    for x in (-300, -180, -40, 120, 250):
        r = np.interp(x, [p[0] for p in prof], [p[1] for p in prof])
        n.add(loft([ring((x + dx, 0, 0), r * 1.12 + 3.4, r * 0.95 + 3.4, 64, (0, 1, 0), (0, 0, 1)) for dx in (-4, 4)], pl, (False, False)))
    # 붉은 옆줄과 창문 줄
    for s in (1, -1):
        rr = lambda x: np.interp(x, [p[0] for p in prof], [p[1] for p in prof])
        pts = [(x, s * rr(x) * 1.135, 0) for x in range(-420, 421, 30)]
        n.add(tube(pts, 6, red, 8, 0.7, (0, 1, 0)))
        win = mat('#FFD45E', 0, 0.4, '#FFB020', 2)
        for i in range(-9, 10):
            x = i * 36
            for z0 in (-46, 40):
                y = rr(x) * 1.12 * math.sqrt(max(0, 1 - (z0 / (rr(x) * 0.95)) ** 2)) + 1.5
                n.add(box(15, 4, 9, win if (i * 7 + z0) % 3 else dk, 1).move(x, s * y, z0))
        # 옆 엔진 포드
        for x in (-210, 120):
            n.add(box(40, 60, 12, dk, 3).rot('X', -s * 24).move(x, s * 172, -84), lathe([(-46, 12), (-40, 19), (20, 22), (40, 18), (44, 10)], dk, 24, 'x').move(x, s * 200, -96), torus(21, 3.4, red, 'x', 28, 8).move(x + 30, s * 200, -96), *[box(4, 4, 74, pl, 1).move(0, 0, 0).rot('X', k * 60).move(x - 54, s * 200, -96) for k in range(3)])
        # 옆 포대
        for x in (-110, 20):
            n.add(ball(20, dk, n=20, m=12).move(x, s * 150, -58), *[cyl(4.4, 64, M_('gun'), 12, 'y', 1).move(x + dx, s * 186, -62) for dx in (-8, 8)])
        # 꼬리 지느러미
        n.add(prism([(-340, 60), (-466, 40), (-520, 170), (-452, 176)], 9, dk, 2.6, 2, 'xy', 60).scale(1, s, 1))
        n.add(prism([(-470, 118), (-430, 128), (-452, 176), (-520, 170)], 10, red, 2, 1, 'xy').scale(1, s, 1))
    for s in (1, -1):
        n.add(prism([(-340, 60), (-466, 40), (-520, 160), (-452, 166)], 9, dk, 2.6, 2, 'xz', 60).scale(1, 1, s), prism([(-478, 108), (-428, 118), (-452, 166), (-520, 160)], 10, red, 2, 1).scale(1, 1, s))
    # 아래 곤돌라: 창문·함교·쌍포
    n.add(box(290, 84, 46, dk, 8, 3, maxlen=70).move(0, 0, -160), box(230, 60, 26, dk, 6, 2).move(0, 0, -192), prism([(145, -182), (184, -166), (176, -146), (145, -138)], 70, M_('glass'), 4, 2), box(250, 44, 26, hull, 4).move(0, 0, -132))
    for s in (1, -1):
        n.add(*[box(13, 3, 12, mat('#FFD45E', 0, 0.4, '#FFB020', 2), 1).move(-120 + i * 22, s * 42.6, -158) for i in range(12)], *[cyl(7, 90, M_('gun'), 14, 'x', 1.4).move(150, s * 20, -196)], ball(16, dk).move(110, s * 20, -196))
    n.add(*[ball(5, M_('tail')).move(math.cos(a) * 330, math.sin(a) * 120, -104) for a in [TAU * i / 10 for i in range(10)]])
    n.add(box(120, 40, 26, dk, 6).move(-20, 0, 152), cyl(3, 80, M_('steel'), 8, 'z').move(-50, 0, 200), ball(6, M_('tail')).move(-50, 0, 242), lathe([(0, 34), (4, 36), (12, 20), (13, 4)], pl, 28, 'z').rot('Y', 40).move(20, 0, 172))
    n.add(lathe([(440, 40), (462, 30), (486, 18), (500, 3)], red, 28, 'x', (False, True)))


@model('turret', reach=30)
def turret(n):
    st, d = mat('#59616E', 0.6, 0.4), M_('dark')
    n.add(box(14, 92, 92, d, 3).move(-8, 0, 0), box(20, 72, 72, st, 5, 2).move(6, 0, 0), *[cyl(4, 5, M_('steel'), 6, 'x', 0.6).move(0, a * 38, b * 38) for a in (1, -1) for b in (1, -1)], *[box(4, 72, 5, M_('yellow') if i % 2 else M_('black'), 0.6).move(15, 0, z) for i, z in enumerate((-30, 30))])
    h = part('head', n, (30, 0, 0), 'head')
    h.add(ball(30, st, n=28, m=18), torus(30.6, 2.6, d, 'z', 32, 8), box(30, 48, 30, st, 6, 2).move(12, 0, 0), box(14, 66, 14, d, 3).move(-4, 0, 0))
    for s in (1, -1):
        h.add(lathe([(20, 8), (44, 7.4), (44.2, 9.4), (52, 9.4), (52.2, 6), (74, 5.6), (74.2, 8), (86, 8), (86, 4.6), (78, 4.6)], M_('gun'), 18, 'x').move(0, s * 13, -4))
        h.add(cyl(9, 22, mat('#6B6040', 0.3, 0.6), 18, 'y', 1.4).move(-10, s * 34, -4))
    h.add(cyl(5, 6, M_('black'), 18, 'x').move(27, 0, 15), ball(3.8, mat('#FF3B30', 0, 0.2, '#FF2A1A', 3)).move(30, 0, 15), box(12, 16, 9, d, 2).move(20, 0, 16))


@model('assault', reach=40)
def assault(n):
    """강습 건쉽: 장갑 지붕을 넓게 펼친 수직이착륙기. 크기·무장 자리는 게임 판정(양옆 캐논 ±150)에 맞춘다"""
    ar, dk, ed, st = mat('#363E4A', 0.5, 0.42), mat('#181C22', 0.5, 0.5), mat('#56616F', 0.55, 0.38), M_('steel')
    gl, red, ol = mat('#1E4A78', 0.6, 0.08, '#0E2A4A', 0.6), mat('#C8352A', 0.3, 0.45), mat('#55633F', 0.3, 0.6)
    n.add(prism([(-82, 66), (-62, 32), (40, 18), (78, 46), (88, 88), (54, 124), (-58, 124)], 76, ar, 6, 2, maxlen=30))
    n.add(prism([(44, 24), (80, 50), (88, 88), (60, 116), (42, 114), (66, 86), (60, 54), (38, 34)], 60, gl, 2.4, 2))
    n.add(*[tube([(46, y, 24), (83, y, 50), (91.4, y, 88), (60, y, 119)], 2, ar, 8) for y in (-29, 0, 29)], tube([(91.5, -30, 86), (91.5, 30, 86)], 1.8, ar, 8), tube([(82, -30, 50), (82, 30, 50)], 1.8, ar, 8))
    for s in (1, -1):
        n.add(prism([(-2, 42), (42, 36), (54, 62), (40, 98), (0, 100)], 2.4, gl, 0.8, 1).move(0, s * 38.4, 0), tube([(-4, s * 40, 40), (44, s * 40, 34), (57, s * 40, 62), (42, s * 40, 101), (-4, s * 40, 103), (-4, s * 40, 40)], 1.6, dk, 8), box(34, 2.4, 40, ed, 1).move(-34, s * 38.6, 72))
        n.add(box(18, 3, 4, mat('#D56A26', 0.2, 0.4, '#7A3A12', 0.6), 0.8).move(-34, s * 40, 98))
    n.add(box(80, 82, 12, dk, 3).move(-18, 0, 15), box(180, 122, 13, ar, 4, 2, (0.92, 0.9), maxlen=50).move(-10, 0, 134), box(124, 74, 10, ed, 3, 2, (0.9, 0.86)).move(8, 0, 145), box(42, 48, 14, dk, 4, 2, (0.8, 0.8)).move(50, 0, 152), ball(8, gl).move(74, 0, 151))
    n.add(*[box(4, 60, 2, dk, 0.5).move(-70 + i * 9, 0, 141.4) for i in range(4)])
    for s in (1, -1):
        # 장갑 날개 두 겹
        n.add(prism([(82, 0), (96, 30), (66, 140), (-96, 150), (-112, 20), (-104, 0)], 11, ar, 3, 2, 'xy', 50).scale(1, s, 1).rot('X', -s * 18).move(-4, s * 54, 128))
        n.add(prism([(54, 0), (60, 60), (30, 116), (-84, 112), (-104, 0)], 9, ed, 2.6, 2, 'xy', 50).scale(1, s, 1).rot('X', -s * 29).move(-2, s * 186, 86))
        n.add(tube([(90, s * 62, 127), (92, s * 82, 121), (64, s * 184, 86)], 3, ed, 8), *[box(5, 100, 2.4, dk, 0.6).rot('X', -s * 18).move(-80 + i * 14, s * 120, 113.4) for i in range(4)])
        n.add(prism([(20, -6), (52, -6), (44, 6), (14, 6)], 2, red, 0.6, 1, 'xy').scale(1, s, 1).rot('X', -s * 18).move(0, s * 130, 110.6))
        # 꼬리 계단판
        for i in range(3):
            n.add(box(74, 48, 6, ar, 2).rot('X', -s * 11).rot('Y', -28).move(-114 - i * 26, s * (34 + i * 20), 100 - i * 22), box(4, 48, 7, red if i == 2 else ed, 1).rot('Y', -28).move(-146 - i * 26, s * (34 + i * 20), 83 - i * 22))
        # 엔진 포드 팔
        n.add(prism([(-14, -8), (14, -8), (10, 8), (-10, 8)], 96, dk, 2.4, 2).rot('X', s * 26).move(0, s * 84, 100), prism([(-9, -6), (9, -6), (7, 6), (-7, 6)], 96, ed, 2, 2).rot('X', -s * 20).move(-26, s * 96, 68))
        # 엔진 포드: 팔각 통·덕트 팬·배기구·쌍 캐논
        c = np.array([6, s * 150, 48])
        n.add(*[p.move(*c) for p in [lathe([(-52, 30), (-46, 40), (-30, 43), (30, 44), (44, 42), (50, 39), (50, 34), (30, 32), (10, 31)], ar, 8, 'x', (True, True)).rot('X', 22.5), torus(38.5, 3, ed, 'x', 40, 8).move(49, 0, 0), lathe([(-66, 26), (-50, 31), (-48, 31)], dk, 24, 'x', (False, False)), lathe([(-58, 25), (-57.9, 0.1)], M_('glow'), 24, 'x', (False, True)), box(60, 6, 9, ed, 2).move(0, s * 42, 0), box(44, 42, 18, ed, 4, 2).move(4, 0, -40)]])
        f = part('fan', n, (51, s * 150, 48), 'fans')
        f.add(lathe([(-6, 9), (2, 8.6), (9, 5), (12, 0.2)], ed, 20, 'x'), *[loft([ring((0, 0, z), 1.3, w, 10).copy() for z, w in [(7, 4), (18, 5.6), (31, 6.6)]], st).rot('Z', 34).rot('X', k * 40) for k in range(9)])
        for dy in (-14, 14):
            n.add(lathe([(0, 6), (24, 5.6), (24.2, 4), (90, 3.8), (90.2, 6), (106, 6), (106, 3), (98, 3)], M_('gun'), 16, 'x').move(12, s * 150 + dy, 4))
        l = part('light', n, (26, s * 194.6, 48), 'lights')
        l.add(box(12, 4, 10, mat('#FFCB4A', 0, 0.3, '#FFB020', 2.4), 1.4))
        # 날개 아래 미사일 발사기 4개
        n.add(box(112, 124, 7, dk, 2).move(6, s * 250, 70))
        for i in range(4):
            y = s * (205 + i * 30)
            n.add(lathe([(-46, 7), (-44, 9.4), (42, 9.6), (46, 9.6), (46, 7.6), (36, 7.6)], dk, 18, 'x').move(6, y, 54), lathe([(34, 6.6), (52, 6), (60, 3.4), (66, 0.2)], red, 16, 'x').move(4, y, 54), box(30, 4, 8, ed, 1).move(6, y, 64), torus(9.8, 1, ed, 'x', 20, 6).move(-14, y, 54))
        # 날개 끝 개틀링
        n.add(box(50, 26, 28, dk, 4, 2).move(4, s * 336, 44), box(16, 10, 34, st, 2).move(-4, s * 334, 62), cyl(13, 22, ol, 20, 'y', 1.6).move(-4, s * 322, 30))
        g = part('gatling', n, (50, s * 336, 44), 'gatlings')
        g.add(*[cyl(2.7, 74, st, 10, 'x', 0.5).move(6, math.cos(a) * 7.4, math.sin(a) * 7.4) for a in [k * TAU / 6 for k in range(6)]], cyl(11.6, 5, dk, 22, 'x').move(-22, 0, 0), cyl(11.6, 4, dk, 22, 'x').move(12, 0, 0), cyl(11.6, 5, dk, 22, 'x').move(38, 0, 0), cyl(3, 60, dk, 10, 'x'))
    # 랜딩기어
    for x, y in ((46, 0), (-50, -30), (-50, 30)):
        n.add(cyl(4, 46, st, 12, 'z').move(x, y, -8), cyl(7, 22, dk, 14, 'z', 1.4).move(x, y, 8), tube([(x - 4, y, 4), (x - 16, y, 16)], 2.2, st, 8), torus(9.4, 4, M_('rubber'), 'y', 22, 10, rt=5.4).move(x, y, -39), cyl(6, 7, st, 14, 'y').move(x, y, -39))
    # 뒤 엔진부·배기구
    n.add(box(54, 74, 58, ar, 6, 2, maxlen=30).move(-98, 0, 82))
    for y in (-20, 20):
        n.add(lathe([(-146, 13), (-142, 16.6), (-122, 18)], dk, 24, 'x', (False, False)).move(0, y, 80), lathe([(-134, 14), (-133.9, 0.1)], M_('glow'), 22, 'x', (False, True)).move(0, y, 80), torus(16.4, 1.6, ed, 'x', 24, 6).move(-143, y, 80))
    # 지붕 위 RPG 둘
    for y in (-34, 34):
        n.add(box(22, 12, 18, dk, 2).move(-10, y, 156), lathe([(-62, 11), (-52, 8), (50, 8), (52, 9.4), (56, 9.4), (56, 6), (46, 6)], ol, 18, 'x').move(-4, y, 170), lathe([(44, 5), (56, 5), (62, 11), (72, 11), (90, 0.4)], ol, 18, 'x').move(-4, y, 170), box(10, 4, 10, st, 1).move(20, y, 182))


@model('chute', reach=40, dark=0.6)
def chute(n):
    """낙하산(원점: 사람 발. 머리 위 180 높이에 덮개)"""
    c = part('canopy', n, (0, 0, 180), 'canopy')
    cols = [mat('#E1463C', 0, 0.75), mat('#F6F3EA', 0, 0.75)]
    G = 16
    for g in range(G):
        rows = []
        for k in range(9):
            phi = math.radians(4 + 76 * k / 8)
            row = []
            for i in range(7):
                u = i / 6
                a = TAU * (g + u) / G
                puff = 1 + 0.055 * math.sin(u * math.pi) * math.sin(phi)
                row.append(np.array([math.sin(phi) * 96 * puff * math.cos(a), math.sin(phi) * 96 * puff * math.sin(a), math.cos(phi) * 62 * puff - (3 * (1 - math.sin(u * math.pi)) if k == 8 else 0)]))
            rows.append(row)
        verts = [p for r in rows for p in r]
        faces = [(k * 7 + i, (k + 1) * 7 + i, (k + 1) * 7 + i + 1, k * 7 + i + 1) for k in range(8) for i in range(6)]
        top = Piece(verts, faces, cols[g % 2])
        c.add(top, Piece([p * 0.985 for p in verts], [f[::-1] for f in faces], cols[g % 2]))
    c.add(torus(7, 1.4, M_('steel'), 'z', 16, 6).move(0, 0, 62))
    line = mat('#E6EBF5', 0, 0.8)
    for g in range(G):
        a = TAU * g / G
        s = 1 if math.sin(a) > 0 else -1
        n.add(tube([(math.cos(a) * 95, math.sin(a) * 95, 188), (0, s * 10, 104)], 0.55, line, 4))
    n.add(*[tube([(0, s * 10, 104), (0, s * 14, 84)], 1.6, mat('#3A4252', 0, 0.8), 6) for s in (1, -1)])


# ── 엄폐물·컨테이너: 한 칸(길이 60)을 이어 붙여 길이를 맞춘다. 두께 44, 높이 84 ──
@model('cover', reach=34, ground=True)
def cover(n):
    c, d = mat('#ADA89E', 0, 0.93, name='body'), mat('#8C877D', 0, 0.95, name='body2')
    team, st = mat('#FFD45E', 0.05, 0.5, name='team'), M_('gun')
    # 방호벽 옆모습(아래가 넓은 콘크리트 블록)
    sec = [(-21.5, 0), (-21.5, 10), (-17, 22), (-15, 70), (-13, 76), (13, 76), (15, 70), (17, 22), (21.5, 10), (21.5, 0)]
    n.add(prism(sec, 58.6, c, 1.2, 1, 'yz', 32))
    n.add(box(58.6, 32, 8.4, team, 1.6, 1).move(0, 0, 79.8))
    for s in (1, -1):
        n.add(box(44, 2, 30, d, 1, 1).move(0, s * 16, 46), box(22, 2.4, 5, team, 0.5, 1).move(0, s * 17, 46), *[cyl(1.8, 3, st, 6, 'y', 0).move(x, s * 17, z) for x in (-18, 18) for z in (35, 57)])
        n.add(*[box(9, 8, 5, M_('black'), 0).move(x, s * 20, 2.6) for x in (-16, 16)])
        for x in (-29, 29):
            n.add(box(3, 5, 60, st, 0.7, 1).move(x, s * 14, 42))
    n.add(*[tube([(x, -5, 83), (x, -5, 88.5), (x, 5, 88.5), (x, 5, 83)], 1.1, st, 5) for x in (-14, 14)])


@model('cover-steel', reach=34, ground=True)
def cover_steel(n):
    a, d, team = mat('#8A97A8', 0.85, 0.3, name='body'), mat('#4C5663', 0.8, 0.4, name='body2'), mat('#FFD45E', 0.2, 0.4, name='team')
    n.add(prism([(-20, 0), (-21, 8), (-16, 76), (-12, 82), (12, 82), (16, 76), (21, 8), (20, 0)], 58.8, a, 1.2, 1, 'yz', 32), box(58.8, 26, 4, team, 1.2, 1).move(0, 0, 82))
    for s in (1, -1):
        n.add(box(50, 3, 28, d, 1, 1).rot('X', s * 4).move(0, s * 19, 28), box(50, 3, 22, a, 1, 1).rot('X', s * 4).move(0, s * 17.4, 60), box(26, 3, 3, M_('cyan'), 0.8).move(0, s * 19.4, 45))
        n.add(*[ball(1.7, M_('chrome'), n=6, m=4).move(x, s * (20.6 - z * 0.055), z) for x in (-21, 21) for z in (18, 38, 53, 67)])


@model('cover-white', reach=34, ground=True)
def cover_white(n):
    w, g = mat('#EEF1F6', 0, 0.45, name='body'), mat('#C5CEDB', 0, 0.5, name='body2')
    n.add(box(58.8, 42, 76, w, 2.4, 2, maxlen=40).move(0, 0, 38), box(59.4, 43.4, 8, mat('#8FF0FF', 0, 0.35, '#3FD0E8', 0.9, name='team'), 1.6).move(0, 0, 79.6))
    for s in (1, -1):
        n.add(box(46, 2, 50, g, 1.4).move(0, s * 20.6, 40), box(38, 2, 42, w, 1.4).move(0, s * 21.4, 40), box(14, 1.6, 3, M_('cyan'), 0.6).move(0, s * 22.4, 26))


@model('container-mid', reach=26, ground=True)
def container_mid(n):
    """컨테이너 골판 한 칸(길이 40, 폭 100, 높이 92)"""
    b = mat('#C04C32', 0.35, 0.5, name='body')
    sec = []
    for i in range(4):
        x = -20 + i * 10
        sec += [(x, 0), (x + 3.4, 0), (x + 5, 3), (x + 8.4, 3)]
    sec.append((20, 0))
    for s in (1, -1):
        v = [(x, s * (46.5 + d), z) for x, d in sec for z in (6, 85)]
        f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(sec) - 1)]
        n.add(Piece(v, f if s < 0 else [q[::-1] for q in f], b))
        n.add(box(40, 5, 7, b, 1).move(0, s * 47.4, 3.6), box(40, 5, 6, b, 1).move(0, s * 47.4, 87))
    n.add(*[box(8, 92, 2.2, b, 0.8, 1).move(-15 + i * 10, 0, 90.6) for i in range(4)], box(40, 92, 2, b, 0).move(0, 0, 89.4))


@model('container-end', reach=26, ground=True)
def container_end(n):
    """컨테이너 문짝 쪽 끝(원점: 끝면, 안쪽은 -X로 6)"""
    b, d = mat('#C04C32', 0.35, 0.5, name='body'), M_('dark')
    n.add(box(4, 90, 82, b, 0.8, 1).move(-3.4, 0, 46), box(6, 100, 7, b, 1, 1).move(-3, 0, 3.6), box(6, 100, 7, b, 1, 1).move(-3, 0, 88))
    for s in (1, -1):
        n.add(box(6.4, 6.4, 91, b, 1, 1).move(-3, s * 46.8, 46), *[box(8, 8, 7, d, 1, 1).move(-3.4, s * 46.4, z) for z in (3.6, 88.6)])
        n.add(box(1.6, 40, 34, b, 0.8, 1).move(-0.8, s * 22, 26), box(1.6, 40, 34, b, 0.8, 1).move(-0.8, s * 22, 66), *[cyl(1.3, 82, M_('chrome'), 6, 'z', 0).move(1, s * y, 46) for y in (12, 32)], *[box(2.4, 12, 3, M_('chrome'), 0.6, 1).move(1.6, s * y, 40) for y in (15, 35)])
    n.add(box(1, 1.4, 82, d, 0.2).move(-0.6, 0, 46), box(1, 20, 9, M_('white'), 0.3).move(0.4, -24, 76))


# ── 옥상·거리 소품 ──
@model('water-tank', reach=50, ground=True)
def water_tank(n):
    w, st = mat('#9A6B42', 0, 0.8), M_('gun')
    for i in range(24):
        a = TAU * i / 24
        n.add(box(5, 17.6, 108, w if i % 3 else mat('#87592F', 0, 0.82), 0.8, 1).move(64, 0, 0).rot('Z', math.degrees(a)).move(0, 0, 104))
    n.add(cyl(62, 104, w, 24, 'z').move(0, 0, 104), *[torus(67.6, 1.5, st, 'z', 40, 6).move(0, 0, z) for z in (58, 82, 106, 130, 152)], lathe([(158, 74), (161, 74), (188, 8), (192, 4)], mat('#5A6470', 0.5, 0.5), 32, 'z'), box(150, 12, 7, st, 1).move(0, 0, 47), box(12, 150, 7, st, 1).move(0, 0, 47))
    for a in (1, -1):
        for b in (1, -1):
            n.add(tube([(a * 48, b * 48, 46), (a * 56, b * 56, 0)], 4.4, st, 8), tube([(a * 49, b * 49, 42), (-a * 55, b * 55, 6)], 1.4, st, 6), box(20, 20, 3, st, 0.8).move(a * 56, b * 56, 1.5))
    n.add(tube([(0, 0, 50), (0, 0, 2)], 5, M_('steel'), 12), *[box(12, 1.6, 1.6, M_('steel'), 0.4).move(0, 70, 8 + i * 12) for i in range(13)], *[tube([(x, 70, 2), (x, 70, 166)], 1.3, M_('steel'), 6) for x in (-6, 6)])


@model('ac-unit', reach=30, ground=True)
def ac_unit(n):
    c, d = mat('#A9B1BC', 0.45, 0.45), M_('dark')
    n.add(box(112, 84, 54, c, 3, 2, maxlen=30).move(0, 0, 34), *[box(8, 80, 8, d, 1).move(x, 0, 4) for x in (-44, 44)])
    for x in (-27, 27):
        n.add(cyl(24, 5, d, 30, 'z', 1).move(x, 0, 62), *[torus(r, 0.8, M_('steel'), 'z', 26, 5).move(x, 0, 65.4) for r in (6, 12, 18, 23.4)], *[box(46, 1.4, 1.4, M_('steel'), 0.3).rot('Z', k * 45).move(x, 0, 65.2) for k in range(4)], *[box(18, 8, 1, mat('#5B6470', 0.5, 0.5), 0.3).rot('X', 24).move(11, 0, 0).rot('Z', k * 72).move(x, 0, 63.6) for k in range(5)])
    for s in (1, -1):
        n.add(*[box(100, 2, 2.4, mat('#7E8794', 0.5, 0.45), 0.6, 1).rot('X', s * 24).move(0, s * 42.4, 14 + i * 5) for i in range(8)])
    n.add(tube([(56, 20, 24), (68, 20, 24), (72, 20, 18), (72, 20, 2)], 3.4, mat('#C06E3C', 0.8, 0.35), 10), tube([(56, 8, 24), (66, 8, 24), (70, 8, 18), (70, 8, 2)], 2.4, M_('rubber'), 10), box(3, 24, 26, mat('#C5CCD6', 0.4, 0.4), 1).move(56.6, -20, 36), box(1, 9, 6, M_('yellow'), 0.3).move(58.4, -20, 42))


@model('vent', reach=30, ground=True)
def vent(n):
    c = mat('#A2ABB7', 0.65, 0.4)
    n.add(box(54, 54, 10, mat('#7E8794', 0.5, 0.5), 2).move(0, 0, 5), cyl(20, 34, c, 24, 'z').move(0, 0, 26), lathe([(42, 21), (46, 31), (50, 33), (72, 33), (82, 20), (88, 5)], c, 28, 'z'), *[box(1.6, 10, 24, c, 0.4).rot('Z', 38).move(34, 0, 60).rot('Z', k * 20) for k in range(18)])


@model('antenna', reach=40, ground=True)
def antenna(n):
    st, wr = M_('steel'), mat('#D8433A', 0.2, 0.5)
    n.add(box(46, 46, 8, M_('conc'), 1.6).move(0, 0, 4))
    H = 250
    legs = [(math.cos(a) * 15, math.sin(a) * 15) for a in (0, TAU / 3, 2 * TAU / 3)]
    f = lambda z: 1 - 0.72 * z / H
    for k in range(5):
        z0, z1 = 8 + k * 48, 8 + (k + 1) * 48
        m = wr if k % 2 else M_('white')
        for i in range(3):
            a, b = legs[i], legs[(i + 1) % 3]
            n.add(tube([(a[0] * f(z0), a[1] * f(z0), z0), (a[0] * f(z1), a[1] * f(z1), z1)], 1.5, m, 6), tube([(a[0] * f(z0), a[1] * f(z0), z0), (b[0] * f(z1), b[1] * f(z1), z1)], 0.8, m, 5), tube([(a[0] * f(z1), a[1] * f(z1), z1), (b[0] * f(z1), b[1] * f(z1), z1)], 0.8, m, 5))
    n.add(cyl(1.4, 46, st, 8, 'z').move(0, 0, 270), ball(5.6, M_('tail')).move(0, 0, 295), lathe([(0, 1), (3, 12), (9, 20)], M_('white'), 24, 'x', (True, False)).move(8, 0, 150), lathe([(9.2, 20), (3.2, 12), (0.4, 1)], M_('white'), 24, 'x', (False, True)).move(8, 0, 150), tube([(9, 0, 150), (22, 0, 150)], 1, st, 6), *[box(3, 7, 26, M_('white'), 1).move(9, 0, 190).rot('Z', a) for a in (60, 180, 300)])


@model('solar', reach=40, ground=True)
def solar(n):
    fr, cell = M_('steel'), mat('#1B3F86', 0.5, 0.14, '#081634', 0.5)
    ps = [box(168, 96, 4, fr, 1), *[box(39, 29, 1.4, cell, 0.5, 1).move(-61.5 + i * 41, -31 + j * 31, 2.4) for i in range(4) for j in range(3)]]
    n.add(*[p.rot('X', 26).move(0, 0, 38) for p in ps], *[tube([(x, -34, 0), (x, -34, 22)], 2.4, fr, 8) for x in (-60, 60)], *[tube([(x, 34, 0), (x, 34, 53)], 2.4, fr, 8) for x in (-60, 60)], *[box(12, 90, 6, M_('conc'), 1).move(x, 0, 3) for x in (-60, 60)])


@model('stair-house', reach=60, ground=True)
def stair_house(n):
    c, d = mat('#A39D92', 0, 0.9), M_('dark')
    n.add(box(156, 126, 186, c, 2.4, 2, maxlen=36).move(0, 0, 93), box(172, 144, 9, mat('#6E747E', 0.3, 0.6), 2).move(0, 0, 190), box(86, 6, 142, d, 1.4).move(0, -61, 71), box(100, 46, 5, mat('#6E747E', 0.4, 0.5), 1.4).rot('X', 8).move(0, -80, 152))
    n.add(box(30, 6, 9, M_('lamp'), 1.6).move(0, -64, 146), *[box(3, 26, 40, mat('#7E8794', 0.5, 0.5), 1).move(s * 78, 20, 120) for s in (1, -1)], *[box(2, 22, 2, d, 0.4).move(s * 79.8, 20, 104 + i * 5) for s in (1, -1) for i in range(7)], cyl(2.4, 180, M_('steel'), 10, 'z').move(70, -65, 92), box(18, 6, 26, mat('#C8352A', 0.2, 0.5), 1.6).move(58, -65, 60))
    n.add(*[box(8, 30, 1.4, M_('yellow') if i % 2 else M_('black'), 0.2).move(-39 + i * 8.7, -78, 0.8) for i in range(10)])


@model('stair-door', reach=30)
def stair_door(n):
    """문(원점: 문 가운데 아래, 앞은 -Y)"""
    w = mat('#96622F', 0.1, 0.55)
    n.add(box(70, 5, 132, w, 1.2).move(0, 0, 66), box(52, 1.4, 48, mat('#83531F', 0.1, 0.6), 1).move(0, -2.8, 36), box(30, 1.6, 34, M_('glass'), 1).move(0, -2.8, 100), box(58, 3, 4, M_('chrome'), 1.2).move(0, -5, 68), *[box(4, 3, 4, M_('chrome'), 0.8).move(s * 26, -3.6, 68) for s in (1, -1)])


@model('street-lamp', reach=40)
def street_lamp(n):
    p = mat('#3C434F', 0.6, 0.45)
    n.add(lathe([(0, 13), (6, 13), (9, 8), (40, 6.4), (42, 5.4), (300, 3.6)], p, 14, 'z'), tube([(0, 0, 298), (0, -4, 316), (0, -22, 324), (0, -46, 324)], [3.6, 3.4, 3, 2.6], p, 10), box(18, 44, 6, p, 2.4, 2, (0.7, 0.9)).move(0, -54, 325), box(13, 34, 2, mat('#FFE2A8', 0, 0.3, '#FFC870', 3), 0.6).move(0, -55, 321.4), box(1.6, 8, 14, M_('yellow'), 0.4).move(6.4, 0, 60))


@model('bomb', reach=26)
def bomb(n):
    d = mat('#23262D', 0.65, 0.35)
    n.add(ball(22, d, n=28, m=18).move(0, 0, 22), torus(22.2, 1.8, M_('yellow'), 'z', 32, 8).move(0, 0, 22), cyl(8, 7, M_('steel'), 18, 'z', 1.2).move(0, 0, 45), tube([(0, 0, 48), (2, 0, 54), (7, 0, 58), (10, 0, 62)], 1.6, mat('#B89A5A', 0, 0.8), 8))
    n.add(decal([n.pieces[0]], ellipse(0, 22, 8.6, 8.6), mat('#F2F4F7', 0, 0.6), 0.5, 2.5), decal([n.pieces[0]], ellipse(-3, 23.6, 2, 2.4, 10), d, 0.9, 1.5), decal([n.pieces[0]], ellipse(3, 23.6, 2, 2.4, 10), d, 0.9, 1.5))
    l = part('light', n, (11, 0, 64), 'light')
    l.add(ball(4.6, mat('#FF3B30', 0, 0.2, '#FF2A1A', 3)))


@model('cannon', reach=60, ground=True)
def cannon(n):
    st, d = mat('#59616E', 0.65, 0.4), M_('dark')
    n.add(lathe([(0, 116), (10, 116), (14, 108), (40, 98), (44, 92), (60, 88), (62, 80)], st, 40, 'z'), torus(104, 3, M_('yellow'), 'z', 48, 8).move(0, 0, 24), *[cyl(4.4, 5, M_('steel'), 6, 'z', 0.8).move(math.cos(a) * 110, math.sin(a) * 110, 12) for a in [TAU * i / 12 for i in range(12)]])
    n.add(box(190, 26, 28, d, 4, 2).move(0, -92, 66))
    h = part('holder', n, (0, 0, 0), 'holder')
    h.add(cyl(70, 10, d, 36, 'z', 2).move(0, 0, 66), *[prism([(-46, 66), (46, 66), (26, 150), (-10, 160), (-30, 130)], 13, st, 3, 2).move(0, s * 44, 0) for s in (1, -1)], cyl(12, 116, M_('steel'), 20, 'y', 2).move(0, 0, 130))
    ps = [lathe([(-92, 10), (-90, 26), (-80, 36), (-40, 37), (-38, 33), (30, 30), (32, 34), (44, 34), (46, 27), (140, 22), (142, 29), (170, 29), (170, 17), (120, 17)], mat('#373D47', 0.75, 0.35), 32, 'x'), ball(11, M_('steel')).move(-100, 0, 0), *[torus(37.6, 2, M_('yellow'), 'x', 36, 8).move(x, 0, 0) for x in (-70, -50)], *[cyl(5, 130, M_('steel'), 12, 'x').move(40, s * 32, -10) for s in (1, -1)]]
    h.add(*[p.rot('Y', -20).move(0, 0, 130) for p in ps])
    for i in range(4):
        s = part('slot', n, (-60 + i * 40, -96, 82), 'slots')
        s.add(ball(13, mat('#777777', 0, 0.35, '#777777', 1, name='slot'), n=18, m=12))


@model('marker', reach=40, ground=True)
def marker(n):
    st, d = M_('steel'), M_('dark')
    n.add(lathe([(0, 72), (8, 72), (12, 64), (18, 60), (20, 40), (28, 22), (30, 14)], d, 36, 'z'), lathe([(28, 13), (120, 10), (122, 14), (130, 14), (132, 9), (210, 7), (214, 12), (222, 12), (226, 4)], st, 24, 'z'), *[torus(r, 1.8, M_('cyan'), 'z', 32, 6).move(0, 0, z) for r, z in ((62, 17), (13.6, 126), (12, 218))], *[prism([(20, 20), (54, 20), (20, 70)], 5, d, 1.4).rot('Z', 90 * k) for k in range(4)])


@model('jump-pad', reach=30)
def jump_pad(n):
    """점프 패드(반지름 70)"""
    d = mat('#2C313A', 0.65, 0.38)
    n.add(lathe([(0, 78), (4, 78), (9, 70), (10, 64), (8, 60), (7, 40), (8, 38), (8, 0.1)], d, 48, 'z'), *[box(16, 12, 7, mat('#59616E', 0.7, 0.35), 1.6).move(72, 0, 4).rot('Z', 45 * k + 22) for k in range(8)], *[prism([(24, -9), (36, 0), (24, 9), (28, 0)], 1.6, M_('cyan'), 0.4, 1, 'xy').rot('Z', 90 * k).move(0, 0, 8.6) for k in range(4)])
    g = part('glow', n, (0, 0, 9), 'glow')
    g.add(torus(54, 5, mat('#5FEFFF', 0, 0.3, '#3FE6FF', 2.6), 'z', 48, 10, rt=3))


@model('balloon', reach=60)
def balloon(n):
    """방공 기구(반지름 100 기준)"""
    s, d = mat('#B9C1CD', 0.35, 0.4), mat('#8791A0', 0.4, 0.45)
    prof = [(-150, 4), (-140, 24), (-110, 48), (-60, 72), (0, 82), (60, 78), (110, 58), (140, 32), (152, 6)]
    rows = [[q * np.array([1, 1 - 0.02 * (i % 4 == 0), 1 - 0.02 * (i % 4 == 0)]) for i, q in enumerate(ring((x, 0, 0), r, r, 48, (0, 1, 0), (0, 0, 1)))] for x, r in prof]
    n.add(loft(rows, s))
    for a in (90, 210, 330):
        n.add(loft([ring((x, 0, z), 26 * k, 7 * k, 18) for x, z, k in [(-104, 46, 1.1), (-122, 74, 1.1), (-136, 98, 0.8), (-140, 106, 0.3)]], d).rot('X', a - 90))
    n.add(*[tube([(x, s2 * 34, -66 if abs(x) < 50 else -52), (0, 0, -150)], 0.9, d, 5) for x in (-70, 0, 70) for s2 in (1, -1)], cyl(1.2, 800, d, 5, 'z', 0).move(0, 0, -550), ball(7, M_('tail')).move(156, 0, 0), torus(80, 2, mat('#D8433A', 0, 0.5), 'x', 48, 6).move(20, 0, 0))


@model('r10', reach=26)
def r10(n):
    """전투 드론 R-10(원점: 몸 가운데 아래). 앞 +X, 양옆 회전날개 넷, 레이저 발사기 둘"""
    a, d, l = mat('#76808F', 0.6, 0.35), mat('#2B3038', 0.6, 0.45), mat('#A9B3C1', 0.6, 0.3)
    n.add(loft([ring((x, 0, 70), w, h, 30, (0, 1, 0), (0, 0, 1), 3.4) for x, w, h in [(-62, 16, 14), (-56, 28, 23), (-34, 36, 29), (10, 38, 30), (40, 33, 26), (54, 24, 18), (58, 16, 12)]], a), box(70, 50, 8, l, 3).move(-8, 0, 99), box(52, 80, 14, d, 4).move(-6, 0, 68))
    n.add(box(8, 44, 13, M_('black'), 4, 2).move(55, 0, 76), box(6, 9, 6, mat('#FF3B30', 0, 0.2, '#FF2A1A', 3), 2).move(58, 9, 76), box(6, 5, 4, mat('#FF8A80', 0, 0.2, '#FF5A4A', 2), 1.4).move(58, -6, 76))
    n.add(cyl(15, 12, d, 24, 'z', 2).move(4, 0, 38), ball(19, d, n=26, m=16).move(6, 0, 24), cyl(12, 8, l, 26, 'x', 1).move(21, 0, 24), ball(10, mat('#2E7FB8', 0.3, 0.06, '#1A5A8A', 1), (0.5, 1, 1)).move(24, 0, 24))
    for s in (1, -1):
        n.add(box(66, 13, 15, d, 3).move(26, s * 46, 60), lathe([(58, 6), (84, 6), (84.2, 9), (98, 9), (98, 5), (92, 5)], M_('gun'), 18, 'x').move(0, s * 46, 60), lathe([(93, 5), (93.1, 0.1)], mat('#FF3B30', 0, 0.2, '#FF2A1A', 3), 16, 'x', (False, True)).move(0, s * 46, 60), *[torus(7, 1, mat('#FF3B30', 0, 0.2, '#FF2A1A', 2), 'x', 18, 6).move(x, s * 46, 60) for x in (66, 74)])
        for x in (-46, 42):
            n.add(tube([(x * 0.5, s * 24, 92), (x, s * 52, 108), (x * 1.2, s * 72, 112)], [6, 4.6, 4], d, 10), cyl(8, 16, d, 18, 'z', 2).move(x * 1.2, s * 72, 114), torus(37, 2.4, a, 'z', 36, 8, rt=3.6).move(x * 1.2, s * 72, 120))
            p = part('prop', n, (x * 1.2, s * 72, 124), 'rotors')
            p.add(cyl(4, 6, l, 12, 'z', 1), *[box(31, 6.4, 1.2, M_('black'), 0.4).rot('X', 12).move(18, 0, 0).rot('Z', k * 120) for k in range(3)])
    n.add(tube([(-50, 14, 92), (-58, 14, 116)], 1, M_('steel'), 6), ball(2.6, M_('tail')).move(-58, 14, 118))


@model('snow-pile', reach=30, ground=True, dark=0.7)
def snow_pile(n):
    rnd = random.Random(5)
    n.add(*[ball(1, mat('#EEF3FA', 0, 0.9), (r, r * 0.8, r * 0.5), 18, 10).move(x, y, 0) for x, y, r in ((0, 0, 60), (46, 14, 38), (-48, -10, 40), (12, 34, 34), (-20, -32, 32))])


def main(out, names):
    path = os.path.join(out, 'world.glb')
    reset()
    total = 0
    for name in names or MODELS:
        fn, opt = MODELS[name]
        n = Node(name, props={'model': name})
        fn(n)
        t = tris(n)
        total += t
        finish(n, **opt)
        print(f'## {name}: {t} tris', flush=True)
    export(path)
    print(f'## total {total} tris, {os.path.getsize(path) // 1024} KB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
