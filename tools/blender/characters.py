"""3D 캐릭터: 몸·머리·옷 모델, 뼈대, 동작(idle·run·jump·slide·death·victory)을 만들어 GLB로 내보낸다.

실행: python characters.py <내보낼 폴더> [캐릭터 id ...]
"""
import math
import os
import sys
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403


def lerp(a, b, t):
    return a + (b - a) * t


def clamp01(t):
    return max(0.0, min(1.0, t))


def ease(t):
    t = clamp01(t)
    return t * t * (3 - 2 * t)


class Fig:
    """몸 치수와 뼈 자리. 팔은 45° 아래로 벌린 자세(A 포즈)로 만든다"""

    def __init__(self, hip, knee, hipy, chest, shoulder, shy, neck, head, upper, fore, ankle=9, foot=12):
        self.hip, self.knee, self.hipy, self.chest = hip, knee, hipy, chest
        self.shoulder, self.shy, self.neck, self.head = shoulder, shy, neck, head
        self.upper, self.fore, self.ankle, self.foot = upper, fore, ankle, foot
        s = math.sqrt(0.5)
        self.arm = np.array([0, s, -s])  # 왼팔 방향
        self.sh = np.array([0, shy, shoulder], float)

    # 무게 함수
    def torso(self, x, y, z):
        keys = [(self.hip + 2, 'hips'), (lerp(self.hip, self.chest, 0.55), 'spine'), (self.chest + 4, 'chest')]
        if z <= keys[0][0]:
            return {'hips': 1}
        for (a, n), (b, m) in zip(keys, keys[1:]):
            if z <= b:
                t = ease((z - a) / (b - a))
                return {n: 1 - t, m: t}
        return {'chest': 1}

    def leg(self, side):
        def w(x, y, z):
            k = ease((z - (self.knee - 6)) / 12)
            return {f'thigh.{side}': k, f'shin.{side}': 1 - k}
        return w

    def skirt(self, x, y, z):
        """치마·코트 자락: 아래로 갈수록 다리를 조금 따라간다"""
        t = clamp01((self.hip + 2 - z) / 30) * 0.55
        k = ease((y / (self.hipy * 1.6) + 1) / 2)
        return {'hips': 1 - t, 'thigh.L': t * k, 'thigh.R': t * (1 - k)}

    def armw(self, side):
        sg = 1 if side == 'L' else -1

        def w(x, y, z):
            d = np.dot(np.array([x, y * sg, z]) - self.sh, self.arm)
            k = ease((d - (self.upper - 5)) / 10)
            return {f'upperarm.{side}': 1 - k, f'forearm.{side}': k}
        return w

    def on_arm(self, d, x=0.0, out=0.0):
        """왼팔 위의 점: 어깨에서 d만큼, 앞으로 x, 팔 바깥쪽으로 out"""
        return self.sh + self.arm * d + np.array([x, 0, 0]) + np.array([0, 1, 1]) * math.sqrt(0.5) * out

    # ── 몸 부품 ──
    def sleeve(self, n, material, radii, start=-3.0, end=None, cuff=None):
        """radii: [(어깨에서 거리, 앞뒤 반지름, 두께 반지름)]"""
        rows = []
        up = np.array([0, 1, 1]) * math.sqrt(0.5)
        for d, a, b in radii:
            rows.append(ring(self.on_arm(d), a, b, 16, (1, 0, 0), up, 2.15))
        p = loft(rows, material)
        n.add(p, w=self.armw('L'))
        n.add(p.mirror(), w=self.armw('R'))

    def hand(self, n, skin, size=1.0, glove=None, cuff=None):
        """총을 쥔 주먹. 손 좌표계: F(팔 방향)=팔, U(손잡이 축 위)=앞(+X), 손바닥은 몸 쪽"""
        m = glove or skin
        s = size
        ps = [ball(5.2 * s, m, (1.05, 0.72, 1.0), 14, 10).move(4.2 * s, 0.6 * s, 0)]
        for i in range(4):  # 손가락: 손잡이를 앞에서 감싼다
            z = (3.6 - i * 2.35) * s
            r = (1.55 - abs(i - 1.2) * 0.1) * s
            ps.append(tube([(4.5 * s, 2.6 * s, z), (8.4 * s, 2.7 * s, z), (10.2 * s, 0.6 * s, z), (9.4 * s, -2.0 * s, z), (6.4 * s, -3.0 * s, z)],
                           [r, r * 1.05, r * 1.05, r, r * 0.85], m, 8, side=(0, 0, 1)))
        ps.append(tube([(2.2 * s, -1.2 * s, 3.4 * s), (5.0 * s, -3.4 * s, 5.4 * s), (8.4 * s, -2.9 * s, 5.8 * s)], [1.9 * s, 1.75 * s, 1.35 * s], m, 8, side=(0, 0, 1)))
        # F=팔, U=+X, S=바깥쪽: 손 좌표 x→F, z→U, y→바깥(up)
        up = np.array([0, 1, 1]) * math.sqrt(0.5)
        base = self.on_arm(self.upper + self.fore - 1)
        mtx = Matrix.Identity(4)
        cols = [self.arm, up, np.array([1, 0, 0])]
        for c in range(3):
            for r in range(3):
                mtx[r][c] = cols[c][r]
            mtx[c][3] = base[c]
        for p in ps:
            p.xf(mtx)
            n.add(p, w='hand.L')
            n.add(p.mirror(), w='hand.R')

    def legs(self, n, material, radii, w=True):
        """radii: [(z, 앞뒤, 좌우, x 밀기, y 자리)]"""
        rows = [ring((x, y, z), a, b, 18, p=2.2) for z, a, b, x, y in radii]
        p = loft(rows, material)
        n.add(p, w=self.leg('L'))
        n.add(p.mirror(), w=self.leg('R'))

    def shoes(self, n, upper, sole, L=26, W=12, H=10, toe=None, y=None, laces=None):
        y = self.hipy + 0.5 if y is None else y
        rows = []
        for t, h, w, dz in [(-0.36, 0.5, 0.55, 0), (-0.32, 0.85, 0.82, 0), (-0.12, 1.05, 0.92, 0), (0.08, 0.95, 0.95, 0), (0.3, 0.68, 1.05, 0), (0.5, 0.55, 1.0, 0), (0.6, 0.42, 0.72, 0), (0.64, 0.2, 0.35, 0)]:
            rows.append(ring((t * L, 0, 1.6 + h * H / 2), h * H / 2, w * W / 2, 16, (0, 0, 1), (0, 1, 0), 2.5))
        body = loft(rows, upper)
        out = [(-0.38, 0.36), (-0.3, 0.46), (0, 0.44), (0.3, 0.54), (0.5, 0.52), (0.62, 0.36), (0.66, 0.0)]
        poly = [(a * L, b * W) for a, b in out] + [(a * L, -b * W) for a, b in out[::-1][1:]]
        parts = [body, prism(smooth(poly, 1), 2.6, sole, 0.5, 1, 'xy').move(0, 0, 1.4)]
        if toe:
            parts.append(ball(1, toe, (L * 0.17, W * 0.52, H * 0.3), 14, 8).move(L * 0.47, 0, 3.2))
        if laces:
            for i in range(3):
                parts.append(tube([(L * (0.1 + i * 0.09), -W * 0.3, H * (0.92 - i * 0.12)), (L * (0.12 + i * 0.09), 0, H * (1.06 - i * 0.13)), (L * (0.1 + i * 0.09), W * 0.3, H * (0.92 - i * 0.12))], 0.6, laces, 6))
        for p in parts:
            p.move(0, y, 0)
            n.add(p, w='foot.L')
            n.add(p.mirror(), w='foot.R')


CHIBI = dict(hip=48, knee=28, hipy=9.5, chest=74, shoulder=83, shy=17, neck=90, head=94, upper=20, fore=19)
TALL = dict(hip=90, knee=49, hipy=7.2, chest=118, shoulder=135, shy=15, neck=143, head=149, upper=28, fore=26)

INK = '#17181D'


# ── 얼굴·머리 부품 ──
def shades(cx, z, half, w, h, lens='#0B0D12', frame='#111318', wrap=16, temple=30):
    """선글라스: 둥근 네모 렌즈 둘(번쩍이는 빗금), 다리, 코걸이. cx: 얼굴 앞면 x"""
    out = []
    fm, lm, glare = mat(frame, 0.2, 0.25), mat(lens, 0.6, 0.08), mat('#DDE6F2', 0.1, 0.2, '#8FA3BF', 0.35)
    for s in (1, -1):
        poly = smooth([(-w / 2, h * 0.46), (w / 2, h * 0.52), (w * 0.46, -h * 0.34), (w * 0.2, -h * 0.5), (-w * 0.3, -h * 0.46), (-w * 0.48, -h * 0.1)], 2)
        parts = [prism([(a * 1.1, b * 1.14 + 0.2) for a, b in poly], 3.2, fm, 0.8, 2, 'yz'), prism(poly, 3.4, lm, 0.6, 2, 'yz').move(0.7)]
        for a, bw in ((-0.12, 0.13), (0.1, 0.06)):
            g = [(a * w, h * 0.34), ((a + bw) * w, h * 0.34), ((a + bw - 0.2) * w, -h * 0.3), ((a - 0.2) * w, -h * 0.3)]
            parts.append(prism(g, 0.3, glare, 0, 1, 'yz').move(2.5))
        for p in parts:
            if s < 0:
                pass
            p.rot('Z', wrap).move(cx, half, z)
            if s < 0:
                p.scale(1, -1, 1)
        out += parts
        out.append(tube([(cx - 2.5, s * (half + w * 0.52), z + h * 0.3), (cx - temple * 0.5, s * (half + w * 0.66), z + h * 0.3), (cx - temple, s * (half + w * 0.62), z + h * 0.2)], 1.3, fm, 6, side=(0, 0, 1)))
    out.append(tube([(cx + 1.6, -half + w * 0.42, z + h * 0.22), (cx + 3, 0, z + h * 0.3), (cx + 1.6, half - w * 0.42, z + h * 0.22)], 1.4, fm, 6, side=(0, 0, 1)))
    return out


def lock(p0, p1, p2, r, material, flat=1.6, side=(0, 1, 0), n=7, base=0.75):
    """머리카락 한 가닥: 뿌리에서 끝으로 가늘어지는 납작한 뿔"""
    pts = curve(p0, p1, p2, n)
    rad = [r * (base + (1 - base) * math.sin(min(1, t * 3) * math.pi / 2)) * (1 - t ** 2.2) for t in np.linspace(0, 1, n)]
    return tube(pts, rad, material, 8, flat, side)


def cap_hair(c, r, material, line, n=36, m=22):
    """머리 겉에 덮는 머리칼 껍질. line(각도) → 그 방향의 아래 경계 높이(머리 중심 기준, -1~1)"""
    rows = []
    for k in range(m + 1):
        t = k / m
        row = []
        for i in range(n):
            a = TAU * i / n
            lo = math.asin(max(-0.98, min(0.98, line(a))))
            phi = lerp(math.pi / 2 - 0.02, lo, t)
            puff = 1 + 0.0 * t
            row.append((c[0] + math.cos(phi) * math.cos(a) * r[0] * puff, c[1] + math.cos(phi) * math.sin(a) * r[1] * puff, c[2] + math.sin(phi) * r[2]))
        rows.append(np.array(row))
    # 안으로 접어 두께를 준다
    last = rows[-1]
    rows.append((last - c) * 0.9 + c)
    return loft([list(map(np.array, x)) for x in rows], material, (True, False))


def sph(c, r, yaw, pitch):
    """타원 머리 겉의 점(yaw 0 = 앞, 90 = 왼쪽)"""
    a, b = math.radians(yaw), math.radians(pitch)
    return np.array([c[0] + r[0] * math.cos(b) * math.cos(a), c[1] + r[1] * math.cos(b) * math.sin(a), c[2] + r[2] * math.sin(b)])


def head_shape(c, r, material, jaw=0.0, n=36, m=26, cheek=0.0):
    """머리: 타원에 턱(아래로 갈수록 좁아짐)과 볼을 더한 모양"""
    p = ball(1, material, n=n, m=m)

    def f(x, y, z):
        k = max(0.0, -z)
        s = 1 - jaw * k ** 1.5
        ch = 1 + cheek * math.exp(-((z + 0.35) / 0.3) ** 2)
        return (c[0] + x * r[0] * (1 - jaw * 0.45 * k ** 1.5) + jaw * 5 * k ** 2, c[1] + y * r[1] * s * ch, c[2] + z * r[2])
    return p.deform(f)


# ── 정장(온이름·피자럭스·요원) ──
def suit(n, F, tie, cloth='#23252D', lapel='#2F323C', shirt='#F2F4F7'):
    cm, lm, sm, tm = mat(cloth, 0, 0.72), mat(lapel, 0, 0.55), mat(shirt, 0, 0.8), mat(tie, 0.05, 0.5)
    pants = mat('#1D1F26', 0, 0.78)
    n.add(loft([ring((0, 0, z), a, b, 24, p=2.3) for z, a, b in [(37, 7, 12), (41, 11, 16.5), (48, 12.2, 17.6), (55, 11.5, 16)]], pants), w=F.torso)
    body = loft([ring((x, 0, z), a, b, 40, p=2.35) for z, a, b, x in [
        (42.5, 13.8, 19.6, 0), (43.2, 14.6, 20.4, 0), (48, 14.4, 20, 0), (56, 13.4, 18, 0), (62, 13.2, 17.4, 0), (70, 14, 18.6, 0.4), (77, 14, 19.6, 0.4), (82, 12.8, 19.4, 0), (86, 10.6, 16.4, -0.4), (89.5, 7.6, 10, -0.6), (92, 6, 7, -0.6)]], cm)
    n.add(body, w=F.torso)
    t = bvh_of([body])
    n.add(decal(t, [(-6.4, 90.5), (6.4, 90.5), (4.6, 80), (0.9, 64), (-0.9, 64), (-4.6, 80)], sm, 0.25, 2.5), w=F.torso)
    # 앞섶: 단추 아래로 갈라진 자락 사이의 허리띠·바지
    n.add(decal(t, [(-1.0, 57), (1.0, 57), (3.6, 43.6), (-3.6, 43.6)], pants, 0.3, 2.5), w=F.torso)
    n.add(decal(t, [(-1.6, 51), (1.6, 51), (2.0, 48), (-2.0, 48)], mat('#B9BEC8', 0.9, 0.3), 0.7, 2), w=F.torso)
    for q in (decal(t, [(5.4, 91), (8.2, 88.6), (11.4, 81), (8.4, 79.6), (9.8, 76.6), (1.0, 60.5), (0.4, 64), (3.8, 80)], lm, 1.0, 2.5),
              decal(t, [(8, 53.4), (15.5, 54.6), (15.7, 52.0), (8.2, 50.8)], lm, 0.7, 2.5)):
        n.both(q, w=F.torso)
    n.add(decal(t, [(9.2, 75.2), (14.4, 76.2), (14.4, 74.4), (9.4, 73.4)], sm, 0.8, 2), w=F.torso)
    n.add(prism(smooth([(-2.6, 88.6), (2.6, 88.6), (1.7, 83.6), (-1.7, 83.6)], 1), 3.2, tm, 0.8, 2, 'yz').rot('Y', 10, (0, 0, 86)).move(11.2, 0, 0), w=F.torso)
    n.add(decal(t, [(-1.5, 84.4), (1.5, 84.4), (3.2, 70.5), (0, 65.5), (-3.2, 70.5)], tm, 1.1, 1.8), w=F.torso)
    for z in (60, 54.6):
        b = cyl(1.25, 1.2, mat('#0C0D11', 0.3, 0.35), 10, 'x', 0.3)
        n.add(b.move(13.8 + (0.4 if z < 56 else 0), 1.8, z), w=F.torso)
    n.both(prism([(1, 92.6), (7.4, 91.4), (6.6, 87.4), (1.2, 86.6)], 2.0, sm, 0.6, 1, 'yz').rot('Y', 18, (0, 0, 90)).rot('Z', 24).move(6.3, 0.2, 0), w=F.torso)  # 셔츠 깃
    # 소매·소맷부리
    L = F.upper + F.fore
    F.sleeve(n, cm, [(-6, 4, 4), (-4, 7, 6.8), (0, 8.4, 8), (6, 8, 7.4), (F.upper - 4, 7.2, 6.8), (F.upper, 7.4, 6.8), (F.upper + 5, 6.9, 6.4), (L - 6, 6.8, 6.4), (L - 3.6, 7, 6.6), (L - 3.4, 5.4, 5)])
    F.sleeve(n, sm, [(L - 8, 5.4, 5), (L - 2.0, 5.9, 5.5), (L - 0.8, 5.7, 5.3), (L - 0.7, 4, 4)])
    F.legs(n, pants, [(47, 9, 8, 0, 8.6), (44, 10.4, 9.4, 0, 9), (36, 10, 9.2, 0, 9.6), (F.knee + 3, 8.8, 8.4, 0.4, 9.8), (F.knee, 8.9, 8.5, 0.6, 9.8), (F.knee - 4, 8.6, 8.4, 0.3, 9.8), (14, 8.6, 8.4, -0.4, 10), (8, 9.4, 9.0, 0, 10), (6.4, 9.4, 9.0, 0.2, 10), (6.4, 6, 6, 0, 10)])
    F.shoes(n, mat('#15161B', 0.25, 0.28), mat('#0A0B0E', 0, 0.8), 27, 13.5, 11, y=10.2)
    n.add(cyl(5.4, 12, mat('#E9B48C', 0, 0.62), 14, 'z').move(-0.4, 0, 91), w=F.torso)


def ear(c, r, skin, yaw=88, pitch=-12, s=6.4):
    p = sph(c, r, yaw, pitch)
    return [ball(s, skin, (0.75, 0.5, 1.05), 14, 10).move(p[0] - 1, p[1] + 0.6, p[2]), ball(s * 0.6, mat('#D08F6B', 0, 0.7), (0.7, 0.35, 1.0), 10, 8).move(p[0] - 0.2, p[1] + 3.0, p[2])]


def earth_arrow(n, F):
    suit(n, F, '#1F6BFF')
    blue, deep = mat('#1673FF', 0.05, 0.32), mat('#0B4FC4', 0.05, 0.4)
    c, r = (0, 0, 133), (41, 44, 42)
    head = head_shape(c, r, blue)
    n.add(head, w='head')
    t = bvh_of([head])
    skin = mat('#FFF1DF', 0, 0.62)
    # 얼굴(위쪽은 뾰족뾰족한 앞머리 모양으로 파인 하얀 얼굴)
    lo = [(35.5 * math.cos(a), 128 + 33 * math.sin(a)) for a in np.linspace(math.radians(18), math.radians(-198), 40)]
    zig = [(-27, 147), (-21, 157), (-13, 148), (-5, 160), (4, 149), (13, 159), (21, 148), (28, 154)]
    face = decal(t, lo + zig, skin, 1.1, 3.2)
    n.add(face, w='head')
    n.add(shades(40.5, 133, 15.8, 25, 17, wrap=20, temple=36), w='head')
    ft = bvh_of([face])
    n.add(decal(ft, smooth([(-15, 118.6), (-13, 119.4), (0, 116.6), (14, 121), (16, 120.4), (12, 108), (3, 101.5), (-7, 105)], 2), mat('#5A0F14', 0, 0.7), 0.5, 2), w='head')
    n.add(decal(ft, ellipse(2.4, 106.4, 6.6, 3.5, 16), mat('#FF4B4B', 0, 0.5), 0.9, 1.8), w='head')
    # 머리 위로 비스듬히 뻗은 화살표(뒤쪽 위로)
    a = Node('tmp')
    shaft = prism([(-10, -14), (10, -14), (9.4, 46), (-9.4, 46)], 17, blue, 3.2, 3, 'xz')
    tip = prism([(-27, 40), (0, 82), (27, 40), (9, 45), (-9, 45)], 17, blue, 3.0, 3, 'xz')
    line = [prism([(-3, -4), (3, -4), (2.4, 56), (0, 62), (-2.4, 56)], 1.4, deep, 0.3, 1, 'xz').move(0, s * 8.6, 0) for s in (1, -1)]
    for p in [shaft, tip, *line]:
        n.add(p.rot('Y', -42).move(-16, 0, 166), w='head')
    # 앞머리 뾰족 가닥
    for y, d in ((-17, -3), (-5, 3), (8, 5), (19, 0)):
        p0 = sph(c, r, math.degrees(math.asin(y / 44)), 52)
        n.add(lock(p0 + [-4, 0, 0], p0 + [6, d * 0.3, 4], p0 + [11, d, -9], 7, blue, 1.4), w='head')


def earth_pizza(n, F):
    suit(n, F, '#FFC61A')
    yel = mat('#FFC928', 0, 0.45)
    c, r = (0, 0, 128), (39, 42, 37)
    head = head_shape(c, r, yel, cheek=0.04)
    n.add(head, w='head')
    t = bvh_of([head])
    n.add(shades(38.5, 131, 15.4, 25, 17, wrap=20, temple=34), w='head')
    n.add(decal(t, smooth([(-15, 116.6), (-13, 117.4), (0, 114.6), (14, 119), (16, 118.4), (12, 106), (3, 99.5), (-7, 103)], 2), mat('#5A0F14', 0, 0.7), 0.5, 2), w='head')
    n.add(decal(t, ellipse(2.4, 104.4, 6.8, 3.6, 16), mat('#FF4B4B', 0, 0.5), 0.9, 1.8), w='head')
    # 피자 모자: 치즈 고깔, 도톰한 빵 테두리, 페퍼로니, 흘러내린 치즈
    tilt = lambda ps: [p.rot('Y', -13, (0, 0, 146)) for p in ps]
    cheese, crust, pep, pepd = mat('#FFCB2E', 0, 0.42), mat('#D9572B', 0, 0.6), mat('#D8232B', 0, 0.45), mat('#A3141C', 0, 0.5)
    cone = loft([ring((lerp(0, -5, k), 0, 148 + 78 * k), lerp(40, 1.4, k ** 0.94), lerp(43, 1.4, k ** 0.94), 40) for k in np.linspace(0, 1, 14)], cheese)
    brim = torus(43, 8.2, crust, 'z', 44, 14, rt=7.0).scale(0.96, 1, 1).move(0, 0, 149)
    bumps = brim.deform(lambda x, y, z: (x * (1 + 0.012 * math.sin(math.atan2(y, x) * 9)), y * (1 + 0.012 * math.sin(math.atan2(y, x) * 9)), z + 0.8 * math.sin(math.atan2(y, x) * 7)))
    ps = [cone, bumps]
    ct = bvh_of([cone])
    for y, z, q, ax, sg in [(-15, 166, 8.4, 'x', 1), (12, 172, 9, 'x', 1), (-6, 189, 6.4, 'x', 1), (4, 206, 4.4, 'x', 1), (16, 164, 8, 'x', -1), (-12, 176, 8.4, 'x', -1), (3, 194, 5.6, 'x', -1),
                            (-4, 164, 8.6, 'y', 1), (-6, 184, 6.6, 'y', 1), (4, 166, 8.6, 'y', -1), (-8, 182, 6.8, 'y', -1)]:
        ps.append(decal(ct, ellipse(y, z, q, q * 1.12, 20), pep, 1.5, 3, ax, sg))
        for u, v, k in ((0.45, 0.3, 0.13), (-0.35, 0.42, 0.11), (-0.2, -0.45, 0.14), (0.4, -0.4, 0.1)):
            ps.append(decal(ct, ellipse(y + q * u, z + q * v, q * k, q * k, 7), pepd, 1.8, 2, ax, sg))
    for a in range(0, 360, 40):
        b = math.radians(a + 12)
        x, y = math.cos(b) * 40, math.sin(b) * 43
        L = 3 + (a * 7 % 5)
        ps.append(tube([(x * 0.96, y * 0.96, 156), (x * 1.12, y * 1.12, 154), (x * 1.18, y * 1.16, 149), (x * 1.17, y * 1.15, 149 - L)], [6.4, 6.6, 5.4, 3.4], cheese, 10, 1.25, (-y, x, 0)))
    n.add(tilt(ps), w='head')


def agent_head(n, F, skin='#F3C29B'):
    sk = mat(skin, 0, 0.6)
    c, r = (0, 0, 129), (38, 41, 38)
    head = head_shape(c, r, sk, jaw=0.16, cheek=0.02)
    n.add(head, w='head')
    n.both(ear(c, r, sk, 90, -10), w='head')
    n.add(shades(37.6, 131, 15.2, 25, 17, wrap=20, temple=34), w='head')
    t = bvh_of([head])
    ink = mat('#7A3B24', 0, 0.8)
    m = curve((0, -7, 109.5), (0, 1, 105.0), (0, 10, 112.5), 9)
    poly = [(p[1], p[2] + 0.7) for p in m] + [(p[1], p[2] - 0.7) for p in m[::-1]]
    n.add(decal(t, poly, ink, 0.4, 1.5), w='head')
    n.add(ball(2.6, sk, (0.8, 0.9, 0.8), 10, 8).move(38.4, 0, 119.6), w='head')
    brow = mat('#15161C', 0, 0.8)
    n.both(decal(t, [(5, 143.6), (22, 148.6), (24, 146.2), (5.4, 140.6)], brow, 0.9, 2), w='head')
    return c, r, t


def isb_agent_1(n, F):
    suit(n, F, '#101116')
    c, r, t = agent_head(n, F)
    h, h2 = mat('#1E1F28', 0.0, 0.55), mat('#2B2D3A', 0.0, 0.52)
    R = (r[0] + 2.4, r[1] + 2.4, r[2] + 3)
    n.add(cap_hair(c, R, h, lambda a: 0.5 if math.cos(a) > 0.55 else (-0.02 if math.cos(a) > -0.1 else -0.5)), w='head')
    rnd = random.Random(3)
    # 위로 뻗친 머리: 뒤로 넘긴 뾰족한 가닥들
    for pitch, count, L, rr in ((30, 11, 17, 9.4), (48, 10, 21, 10.6), (66, 8, 24, 11.4), (84, 4, 25, 11.6)):
        for i in range(count):
            yaw = (i / count) * 360 + pitch * 1.7
            if pitch < 40 and abs((yaw + 180) % 360 - 180) < 28:
                continue
            p = sph(c, R, yaw, pitch)
            d = (p - c) / np.linalg.norm(p - c)
            l = L * rnd.uniform(0.75, 1.15)
            tip = p + d * l + np.array([-l * 0.75, rnd.uniform(-6, 6), l * 0.25])
            n.add(lock(p - d * 7, p + d * l * 0.55 + [0, 0, l * 0.12], tip, rr, h if i % 3 else h2, 1.35, np.cross(d, [0.3, 0, 1])), w='head')
    # 앞머리 가닥(이마로 내려온 몇 가닥)
    for y, dy, l in ((-20, -8, 14), (-8, -4, 10), (22, 9, 16), (12, 4, 9)):
        p = sph(c, R, math.degrees(math.asin(y / 45)), 42)
        n.add(lock(p + [-7, 0, 4], p + [7, dy * 0.4, 8], p + [8, dy, -l], 6.6, h, 1.3), w='head')
    # 뒤통수
    for yaw in range(110, 260, 25):
        p = sph(c, R, yaw, -12)
        d = (p - c) / 44
        n.add(lock(p - d * 5 + [0, 0, 10], p + d * 7, p + d * 6 + [0, 0, -20], 8.5, h, 1.6, np.cross(d, [0, 0, 1])), w='head')


def isb_agent_2(n, F):
    suit(n, F, '#101116')
    c, r, t = agent_head(n, F)
    h, h2 = mat('#1C1D26', 0.0, 0.5), mat('#2C2E3C', 0.0, 0.48)
    R = (r[0] + 5, r[1] + 5.5, r[2] + 8)
    n.add(cap_hair(c, R, h, lambda a: 0.42 if math.cos(a) > 0.5 else (-0.12 if math.cos(a) > -0.15 else -0.62)), w='head')
    # 가르마: 가르마 자리(왼쪽 위)에서 양옆으로 흘러내리는 긴 가닥
    part = np.array([14, 10, 176.0])
    for i, yaw in enumerate(range(-105, 0, 15)):
        p = sph(c, R, yaw, 6 - i * 0.5)
        mid = sph(c, (R[0] + 7, R[1] + 7, R[2] + 6), yaw * 0.72, 48)
        end = p + np.array([3 if yaw > -60 else 0, -2, -6 - (i % 3) * 5 + (20 if yaw > -40 else 9 if yaw > -65 else 0)])
        n.add(lock(part + [-i * 2.4, -i * 0.6, 0], mid, end, 10, h if i % 3 else h2, 1.5, np.cross(mid - c, [0, 0, 1]), 10), w='head')
    for i, yaw in enumerate(range(28, 112, 14)):
        p = sph(c, R, yaw, 4)
        mid = sph(c, (R[0] + 7, R[1] + 6, R[2] + 5), yaw * 0.85 + 8, 50)
        end = p + np.array([2, 1.5, -8 - (i % 2) * 6])
        n.add(lock(part + [-i * 2.6, i * 0.8, 0], mid, end, 9.6, h if i % 3 else h2, 1.5, np.cross(mid - c, [0, 0, 1]), 10), w='head')
    for yaw in range(112, 255, 16):
        p = sph(c, R, yaw, -8)
        d = (p - c) / 44
        n.add(lock(p - d * 4 + [0, 0, 22], p + d * 8, p + d * 2 + [0, 0, -24 - (yaw % 3) * 3], 10, h, 1.6, np.cross(d, [0, 0, 1])), w='head')
    n.add(lock((-14, 6, 172), (-26, 10, 188), (-36, 18, 178), 5, h, 1.2), w='head')


# ── 키 큰 요원(코드네임 X·V·R, 시리우스 K) ──
def tall_head(n, skin, r=(19.5, 18.5, 23), c=(1.5, 0, 169), jaw=0.34, earsize=4.0):
    sk = mat(skin, 0, 0.6)
    head = head_shape(c, r, sk, jaw=jaw)
    n.add(head, w='head')
    n.both(ear(c, r, sk, 92, -6, earsize), w='head')
    n.add(ball(2.2, sk, (1.0, 0.7, 1.1), 10, 8).move(c[0] + r[0] + 0.6, 0, c[2] - 4.5), w='head')
    return c, r, bvh_of([head])


def eyes(n, t, z, y=7.4, w=5.2, h=6.2, iris='#17181D', ir=1.9, lid=0.0, skin=None, wink=False, look=0.4):
    ink, white = mat(INK, 0, 0.5), mat('#FFFFFF', 0, 0.35)
    for s in (1, -1):
        if wink and s < 0:
            m = curve((0, -y - w * 0.9, z - 1.4), (0, -y, z + 3.6), (0, -y + w * 0.9, z - 1.4), 9)
            n.add(decal(t, [(p[1], p[2] + 0.8) for p in m] + [(p[1], p[2] - 0.6) for p in m[::-1]], ink, 0.5, 1.4), w='head')
            continue
        n.add(decal(t, ellipse(s * y, z, w + 0.8, h + 0.8, 20), ink, 0.25, 1.8), w='head')
        n.add(decal(t, ellipse(s * y, z, w, h, 20), white, 0.5, 1.8), w='head')
        n.add(decal(t, ellipse(s * y - s * look, z - h * 0.1, ir, ir * 1.2, 14), mat(iris, 0, 0.25), 0.75, 1.2), w='head')
        if ir > 2.4:
            n.add(decal(t, ellipse(s * y - s * look, z - h * 0.1, ir * 0.55, ir * 0.7, 12), ink, 0.95, 1.2), w='head')
            n.add(decal(t, ellipse(s * y - s * look + 0.8, z + h * 0.22, 0.9, 1.1, 8), white, 1.15, 1), w='head')
        if lid:
            poly = [(s * y + q[0] - s * y, q[1]) for q in ellipse(s * y, z, w + 0.9, h + 0.9, 28) if q[1] > z + h * (1 - 2 * lid)]
            poly = sorted(poly, key=lambda q: math.atan2(q[1] - z, q[0] - s * y))
            n.add(decal(t, poly, skin, 1.0, 1.6), w='head')
            n.add(decal(t, [(s * y - w - 0.8, z + h * (1 - 2 * lid) + 0.6), (s * y + w + 0.8, z + h * (1 - 2 * lid) + 0.6), (s * y + w + 0.8, z + h * (1 - 2 * lid) - 0.6), (s * y - w - 0.8, z + h * (1 - 2 * lid) - 0.6)], ink, 1.2, 1.4), w='head')


def brows(n, t, z, tilt, color, y=7.6, w=5.4, th=1.5):
    n.both(decal(t, [(y - w, z - tilt), (y + w, z + tilt), (y + w, z + tilt + th * 0.6), (y - w, z - tilt + th)], mat(color, 0, 0.8), 0.9, 1.6), w='head')


def torso(n, F, rows, material, p=2.3):
    b = loft([ring((x, 0, z), a, c, 40, p=p) for z, a, c, x in rows], material)
    n.add(b, w=F.torso)
    return bvh_of([b])


NECK = [(138, 5, 5), (152, 5.4, 5.6)]


def neck(n, F, skin):
    n.add(cyl(5, 16, mat(skin, 0, 0.62), 14, 'z').move(-0.5, 0, 146), w=lambda x, y, z: {'chest': 1} if z < 143 else {'neck': 0.5, 'head': 0.5})


def arms(n, F, material, k=1.0, cut=None):
    L = F.upper + F.fore
    rows = [(-5, 3, 3), (-3, 5.4, 5.2), (0, 6.6, 6.2), (7, 6.0, 5.6), (F.upper - 4, 5.2, 5.0), (F.upper, 5.3, 5.0), (F.upper + 6, 5.0, 4.7), (L - 5, 4.6, 4.4), (L - 2, 4.8, 4.6), (L - 1.8, 3, 3)]
    if cut:
        rows = [q for q in rows if q[0] < cut - 0.5] + [(cut, rows[3][1] + 0.4, rows[3][2] + 0.4), (cut + 0.1, 4, 4)]
    F.sleeve(n, material, [(d, a * k, b * k) for d, a, b in rows])


def codename_x(n, F):
    skin = '#F6D9BF'
    blue, trim, jean, seam = mat('#2348A8', 0, 0.7), mat('#C58A4A', 0, 0.65), mat('#7FA9DC', 0, 0.8), mat('#2E4F93', 0, 0.8)
    hem = torso(n, F, [(86, 6, 9, 0), (90, 9, 12, 0), (98, 9, 11.4, 0)], jean)
    t = torso(n, F, [(92, 9.6, 12.8, 0), (93.5, 11.4, 14.4, 0), (97, 10.8, 13.8, 0), (104, 11, 13.4, 0), (116, 11.8, 14.8, 0.4), (128, 11.6, 16, 0.4), (134, 10.2, 15.4, 0), (139, 7.4, 10, -0.4), (143, 6, 7, -0.5)], blue)
    n.add(decal(t, [(-6, 141), (6, 141), (3.4, 126), (0, 119), (-3.4, 126)], mat('#F2C02B', 0, 0.75), 0.3, 2), w=F.torso)
    n.add(decal(t, [(-0.6, 119.5), (0.6, 119.5), (0.6, 94), (-0.6, 94)], mat('#D8DCE4', 0.8, 0.3), 0.5, 2), w=F.torso)
    n.both(decal(t, [(5.6, 141.5), (8, 139.6), (4.6, 125), (0.4, 117.4), (0, 120), (3, 127)], trim, 0.9, 2), w=F.torso)
    n.both(decal(t, [(4.6, 106), (12.2, 109), (12.2, 98), (4.6, 98)], mat('#1B3A8C', 0, 0.75), 0.6, 2.4), w=F.torso)
    n.both(tube([(9.6, 3.6, 137), (11.8, 3.8, 131), (12.8, 3.6, 124)], 0.7, mat('#F4F4F0', 0, 0.7), 6), w=F.torso)
    n.add(torus(8.8, 3.8, blue, 'z', 28, 10, rt=3.2).scale(0.95, 1.1, 1).rot('Y', -14).move(-2.4, 0, 141.5), w=F.torso)  # 모자(후드)
    n.add(ball(9, blue, (0.7, 1.2, 0.9), 18, 10).move(-9.6, 0, 135.5), w=F.torso)
    arms(n, F, blue, 1.08)
    L = F.upper + F.fore
    F.sleeve(n, trim, [(L - 4, 5.0, 4.8), (L - 3.6, 5.6, 5.4), (L - 0.6, 5.5, 5.3), (L - 0.4, 3, 3)])
    F.legs(n, jean, [(92, 7, 6, 0, 6), (88, 8.4, 7.4, 0, 6.6), (72, 7.6, 7, 0, 7), (F.knee + 5, 6.4, 6.0, 0.3, 7.3), (F.knee, 6.4, 6.1, 0.5, 7.3), (F.knee - 5, 6.1, 5.9, 0.2, 7.4), (22, 6, 5.8, -0.4, 7.6), (11, 6.6, 6.4, 0, 7.8), (9, 6.7, 6.5, 0, 7.8), (9, 4, 4, 0, 7.8)])
    F.shoes(n, mat('#8E959C', 0, 0.75), mat('#EDEFF2', 0, 0.7), 27, 11.5, 11, toe=mat('#DDE1E6', 0, 0.6), y=8, laces=mat('#F4F6F8', 0, 0.8))
    F.hand(n, mat(skin, 0, 0.6), 0.8)
    neck(n, F, skin)
    c, r, h = tall_head(n, skin)
    eyes(n, h, 171.5, 7.2, 5.4, 6.0, ir=1.3)
    brows(n, h, 180, 2.2, INK)
    # 이를 드러낸 씩 웃는 입
    mouth = smooth([(-10, 160.4), (10, 161.4), (7.6, 153.4), (0, 151.2), (-7.4, 153.0)], 2)
    n.add(decal(h, [(a * 1.08, 156.6 + (b - 156.6) * 1.14) for a, b in mouth], mat(INK, 0, 0.6), 0.3, 1.6), w='head')
    n.add(decal(h, mouth, mat('#FFFFFF', 0, 0.35), 0.6, 1.6), w='head')
    for y in (-6, -3, 0, 3, 6):
        n.add(decal(h, [(y - 0.22, 160.6), (y + 0.22, 160.6), (y + 0.22, 152.4), (y - 0.22, 152.4)], mat('#6B7280', 0, 0.7), 0.85, 2), w='head')
    n.add(decal(h, [(-9, 156.9), (9, 157.5), (9, 157.0), (-9, 156.4)], mat('#6B7280', 0, 0.7), 0.85, 2), w='head')
    hair = mat('#1A1A1E', 0, 0.6)
    n.add(cap_hair(c, (r[0] + 1, r[1] + 1.4, r[2] + 1), hair, lambda a: 0.45 if math.cos(a) > 0.4 else (0.05 if math.cos(a) > -0.2 else -0.42)), w='head')
    for yaw, L2 in ((52, 9), (-52, 9), (70, 12), (-70, 12)):
        p = sph(c, (r[0] + 1.6, r[1] + 1.8, r[2]), yaw, 24)
        d = np.array([math.cos(math.radians(yaw)), math.sin(math.radians(yaw)), 0])
        n.add(lock(p + [0, 0, 5], p + d * 3, p + d * 1 + [1, 0, -L2], 3.4, hair, 1.5, (-d[1], d[0], 0)), w='head')
    for yaw in range(115, 250, 22):
        p = sph(c, (r[0] + 1.2, r[1] + 1.2, r[2]), yaw, -14)
        d = (p - c) / 20
        n.add(lock(p + [0, 0, 7], p + d * 4, p + d * 5 + [0, 0, -9], 4.4, hair, 1.5, np.cross(d, [0, 0, 1])), w='head')
    # 야구 모자: 빨강 앞, 파랑 옆·챙
    red, cb = mat('#D5333B', 0, 0.65), mat('#2B57B8', 0, 0.65)
    R = (r[0] + 3.4, r[1] + 3.6, r[2] + 4.2)
    crown = cap_hair(c, R, red, lambda a: 0.36)
    n.add(crown, w='head')
    ct = bvh_of([crown])
    n.add(torus(1, 0.045, cb, 'z', 40, 8, rt=2.0).scale(R[0] * 0.955, R[1] * 0.955, 1).move(c[0], 0, c[2] + R[2] * 0.36), w='head')
    for s in (1, -1):
        n.add(decal(ct, [(-19, 179.4), (2, 179.4), (0, 190), (-9, 195), (-17, 187)], cb, 0.6, 2.4, 'y', s), w='head')
    n.add(ball(1.8, cb).move(c[0], 0, c[2] + R[2] + 0.4), w='head')
    bill = [(0, -17), (12, -16), (21, -9), (24, 0), (21, 9), (12, 16), (0, 17)]
    b = prism(smooth(bill, 2), 2.2, cb, 0.8, 2, 'xy', maxlen=6).deform(lambda x, y, z: (x, y, z - (y / 17) ** 2 * 4.5 - x * 0.08))
    n.add(b.move(c[0] + r[0] * 0.72, 0, c[2] + R[2] * 0.36 + 1.6), w='head')


def codename_r(n, F):
    skin = '#F3DCC0'
    red, dark, gold = mat('#8E1F2B', 0, 0.62), mat('#6B1420', 0, 0.65), mat('#D9A63A', 0.55, 0.35)
    t = torso(n, F, [(84, 10.4, 14.4, 0), (85.5, 11.8, 15.8, 0), (92, 11, 14.6, 0), (102, 9.6, 12, 0), (114, 10.8, 14, 0.4), (127, 11.2, 15.8, 0.4), (134, 10, 15.2, 0), (139, 7.6, 10, -0.4), (145, 6.6, 7.4, -0.4)], red)
    torso(n, F, [(82, 6, 9, 0), (87, 9, 12, 0), (96, 8.6, 11, 0)], dark)
    # 높은 깃과 금빛 안감, 금빛 테두리, 두 줄 단추
    n.add(loft([ring((-0.3, 0, z), a, b, 28) for z, a, b in [(141, 7.2, 8), (148, 8.2, 9.2), (150, 8.4, 9.4), (150, 7.2, 8.2), (143, 6, 6.8)]], gold, (False, False)), w='chest')
    n.both(prism([(1, 146), (8, 148), (9, 140), (3, 135)], 1.8, red, 0.6, 1, 'yz').rot('Z', 28).move(8.6, 0, 0), w='chest')
    n.add(decal(t, [(-0.7, 138), (0.7, 138), (0.7, 85.5), (-0.7, 85.5)], gold, 0.6, 2.4), w=F.torso)
    n.both(decal(t, [(0.4, 139), (7, 138), (11, 128), (9.4, 126), (1, 131)], dark, 0.8, 2.2), w=F.torso)
    for z in (122, 113, 104, 95):
        n.both(ball(1.35, gold, n=10, m=8).move(11.7 if z > 110 else 10.7, 4.6, z), w=F.torso)
    n.both(prism([(-7, -4.6), (7, -4.6), (5.6, 4.6), (-5.6, 4.6)], 1.6, gold, 0.5, 1, 'xy').rot('X', -20).move(0, 15.4, 139.6), w='chest')  # 견장
    n.add(torus(1, 0.05, mat('#3B2218', 0, 0.5), 'z', 36, 8, rt=2.0).scale(10.2, 12.8, 1).move(0, 0, 101), w=F.torso)
    n.add(box(1.6, 6, 5, gold, 0.5).move(10.4, 0, 101), w=F.torso)
    arms(n, F, red, 1.0)
    L = F.upper + F.fore
    F.sleeve(n, gold, [(L - 7.4, 4.8, 4.6), (L - 7, 5.4, 5.2), (L - 5.6, 5.4, 5.2), (L - 5.4, 4, 4)])
    F.legs(n, red, [(92, 7, 6, 0, 6), (88, 8, 7, 0, 6.4), (72, 7, 6.4, 0, 6.8), (F.knee + 5, 5.6, 5.4, 0.3, 7.1), (F.knee, 5.6, 5.4, 0.5, 7.2), (F.knee - 5, 5.3, 5.2, 0.2, 7.2), (22, 5.2, 5.0, -0.4, 7.4), (12, 5.8, 5.6, 0, 7.6), (10.5, 5.8, 5.6, 0, 7.6), (10.5, 3.6, 3.6, 0, 7.6)])
    for a, b in ((86, F.knee + 2), (F.knee - 2, 13)):  # 바지 옆 금빛 줄
        ya, yb = (13.6, 12.8) if a > 60 else (12.8, 13.1)
        p = tube([(0, ya, a), (0.3, (ya + yb) / 2 - 0.1, (a + b) / 2), (0.1, yb, b)], 0.9, gold, 6)
        n.add(p, w=F.leg('L'))
        n.add(p.mirror(), w=F.leg('R'))
    F.shoes(n, mat('#5B3A22', 0.05, 0.4), mat('#2B1A10', 0, 0.8), 28, 11, 11, y=8)
    F.hand(n, mat(skin, 0, 0.6), 0.8)
    neck(n, F, skin)
    c, r, h = tall_head(n, skin, jaw=0.36)
    eyes(n, h, 169.5, 7.2, 5.2, 5.6, ir=1.6, lid=0.42, skin=mat(skin, 0, 0.6))
    brows(n, h, 178, -0.6, INK, th=1.3)
    n.add(decal(h, [(-5, 157.4), (6, 156.4), (6, 155.5), (-5, 156.5)], mat('#7A3B24', 0, 0.8), 0.4, 1.4), w='head')
    # 바가지 머리
    hair, h2 = mat('#17171C', 0.1, 0.36), mat('#24242D', 0.1, 0.34)
    R = (r[0] + 3.6, r[1] + 4, r[2] + 4.6)
    n.add(cap_hair(c, R, hair, lambda a: 0.3 + 0.03 * math.cos(a * 24) if math.cos(a) > 0.45 else (-0.06 if math.cos(a) > -0.2 else -0.42), 72, 24), w='head')


def codename_v(n, F):
    skin = '#F8DCC6'
    white, red, yel, blk = mat('#F6F5F2', 0, 0.6), mat('#C4203A', 0, 0.55), mat('#F4C430', 0.1, 0.45), mat('#23242B', 0.1, 0.5)
    t = torso(n, F, [(92, 7, 9.4, 0), (97, 7.6, 9.6, 0), (104, 7.8, 9.8, 0), (113, 9.6, 12, 0.6), (121, 11.4, 13.6, 1.6), (128, 10.6, 14.4, 1.0), (134, 9, 13.8, 0), (139, 6.6, 8.8, -0.4), (144, 5.4, 6.2, -0.4)], white)
    # 가슴의 노랑·빨강 V 무늬
    n.add(decal(t, [(-8.4, 137.6), (0, 113), (8.4, 137.6), (12, 134.4), (0, 104.6), (-12, 134.4)], red, 0.5, 2), w=F.torso)
    n.add(decal(t, [(-6.2, 138.6), (0, 119), (6.2, 138.6), (8.6, 137.4), (0, 112.6), (-8.6, 137.4)], yel, 0.85, 2), w=F.torso)
    n.add(torus(6.4, 1.6, red, 'z', 28, 8, rt=2.6).move(-0.3, 0, 143), w='chest')
    n.add(torus(1, 0.13, yel, 'z', 36, 8, rt=3.2).scale(8.6, 10.6, 1).move(0, 0, 98.5), w=F.torso)
    n.add([cyl(4.4, 2.6, yel, 18, 'x', 0.6).move(9.6, 0, 98.5), cyl(2.8, 3.2, white, 18, 'x', 0.4).move(9.8, 0, 98.5)], w=F.torso)
    # 치마(주름)
    rows = []
    for z, a in [(98, 8.4), (94, 11.6), (86, 16.2), (76, 20.6), (71, 21.8), (70.4, 21), (76, 19.4), (90, 11)]:
        rr = ring((0, 0, z), a, a * 1.06, 64)
        k = clamp01((97 - z) / 24)
        rows.append([q * np.array([1 + 0.045 * k * math.sin(i * math.pi / 2), 1 + 0.045 * k * math.sin(i * math.pi / 2), 1]) for i, q in enumerate(rr)])
    n.add(loft(rows, red, (False, False)), w=F.skirt)
    n.add(loft([ring((0, 0, z), a, b, 24) for z, a, b in [(80, 5, 8), (86, 9.4, 12.4), (96, 8.6, 11)]], white), w=F.torso)
    arms(n, F, white, 0.86)
    L = F.upper + F.fore
    F.sleeve(n, red, [(3, 5.2, 4.9), (3.4, 5.9, 5.6), (6.4, 5.7, 5.4), (6.8, 4.6, 4.4)])
    F.sleeve(n, blk, [(L - 9, 4.2, 4.0), (L - 8.6, 5.0, 4.8), (L - 1.6, 5.0, 4.8), (L - 1.2, 3, 3)])
    sk = mat(skin, 0, 0.6)
    F.legs(n, sk, [(92, 5.6, 5.2, 0, 5.8), (84, 6.6, 6.2, 0, 6.2), (72, 6.2, 5.8, 0, 6.6), (F.knee + 5, 4.9, 4.7, 0.3, 7.0), (F.knee, 4.8, 4.6, 0.4, 7.1), (F.knee - 8, 4.6, 4.5, 0, 7.2)])
    # 무릎 위까지 오는 하얀 부츠(빨강 테두리)
    F.legs(n, white, [(F.knee + 10, 4, 4, 0.2, 6.9), (F.knee + 10.4, 6.0, 5.7, 0.2, 6.9), (F.knee + 4, 5.8, 5.5, 0.4, 7), (F.knee, 5.6, 5.4, 0.5, 7.1), (F.knee - 5, 5.4, 5.2, 0.2, 7.2), (30, 5.4, 5.2, -0.8, 7.3), (18, 4.6, 4.5, -0.3, 7.5), (9, 5, 4.8, 0, 7.7), (6, 5, 4.8, 0, 7.7)])
    F.legs(n, red, [(F.knee + 8.6, 4, 4, 0.2, 6.9), (F.knee + 9, 6.6, 6.3, 0.2, 6.9), (F.knee + 11.4, 6.7, 6.4, 0.2, 6.9), (F.knee + 11.6, 4, 4, 0.2, 6.9)])
    F.shoes(n, white, red, 25, 9.5, 10, toe=red, y=7.8)
    F.hand(n, sk, 0.74, glove=white)
    neck(n, F, skin)
    c, r, h = tall_head(n, skin, (19, 18.5, 21.5), (1.5, 0, 169), 0.36, 3.4)
    eyes(n, h, 169, 7.8, 5.2, 6.4, iris='#2F8FD8', ir=3.0, wink=True)
    brows(n, h, 179, 0.9, '#5E1F22', th=1.1)
    n.add(decal(h, smooth([(-5.8, 160.6), (6.4, 161.4), (4.6, 153.8), (0, 151.6), (-4, 153.8)], 2), mat('#7A1620', 0, 0.7), 0.4, 1.4), w='head')
    n.add(decal(h, ellipse(0.2, 154.4, 3, 1.9, 12), mat('#F0727C', 0, 0.55), 0.75, 1.2), w='head')
    n.both(decal(h, ellipse(12, 161.5, 2.6, 1.6, 12), mat('#F2A08E', 0, 0.7), 0.35, 1.4), w='head')
    hair, h2 = mat('#6E2226', 0.05, 0.42), mat('#8A2E31', 0.05, 0.4)
    R = (r[0] + 3, r[1] + 3.4, r[2] + 4)
    n.add(cap_hair(c, R, hair, lambda a: 0.55 if math.cos(a) > 0.5 else (0.1 if math.cos(a) > -0.1 else -0.5), 40, 22), w='head')
    root = np.array([12, 6, 191.0])
    for i, yaw in enumerate((-20, -38, -56, -74)):  # 한쪽으로 넘긴 앞머리
        q = sph(c, (R[0] + 1.4, R[1] + 1.4, R[2]), yaw, 22 - i * 9)
        n.add(lock(root + [-i * 3, 0, 0], sph(c, (R[0] + 6, R[1] + 5, R[2] + 5), yaw * 0.55, 50), q, 6.4, hair if i % 2 else h2, 1.5, np.cross(q - c, [0, 0, 1]), 9), w='head')
    for i, yaw in enumerate((34, 56, 76)):
        q = sph(c, (R[0] + 1.2, R[1] + 1.2, R[2]), yaw, 16 - i * 7)
        n.add(lock(root + [-i * 3, 1, 0], sph(c, (R[0] + 4, R[1] + 4, R[2] + 4), yaw * 0.8, 52), q, 5.6, hair if i % 2 else h2, 1.5, np.cross(q - c, [0, 0, 1]), 9), w='head')
    n.both(ball(2.0, yel, n=10, m=8).move(c[0] - 0.4, r[1] + 1.6, 161.5), w='head')
    # 양 갈래로 묶은 긴 머리(흔들리는 뼈 sway)
    for s, side in ((1, 'L'), (-1, 'R')):
        pts = [(-12, s * 13, 166), (-17, s * 21, 163), (-20, s * 26, 150), (-19, s * 28, 134), (-16, s * 27, 118), (-13, s * 23, 106)]
        sw = lambda x, y, z, side=side: {f'sway1.{side}': ease((z - 134) / 16), f'sway2.{side}': 1 - ease((z - 134) / 16)}
        n.add(tube([tuple(p) for p in curve(pts[0], pts[1], pts[2], 5)] + [tuple(p) for p in curve(pts[2], pts[3], pts[5], 9)][1:], [3, 5, 6.2, 6.8, 7, 7.2, 7.4, 7.2, 6.6, 5.6, 4.2, 2.4, 0.4], hair, 12, 0.8, (0, 1, 0)), w=sw)
        n.add(torus(3.4, 1.5, yel, 'y', 16, 8).rot('X', s * 20).move(-14, s * 16, 166), w='head')


def sirius_k(n, F):
    skin = '#EBC7A4'
    blk, tan, olive, dk = mat('#26272C', 0, 0.8), mat('#9C8350', 0, 0.8), mat('#5F6A35', 0, 0.82), mat('#1A1B1F', 0.1, 0.55)
    tand = mat('#7D683E', 0, 0.8)
    t = torso(n, F, [(90, 9.4, 12.4, 0), (98, 9.2, 11.8, 0), (106, 9.6, 12.2, 0), (118, 10.8, 14.6, 0.4), (128, 10.8, 16, 0.4), (134, 9.6, 15.4, 0), (139, 7, 10, -0.4), (143, 5.8, 6.8, -0.5)], blk)
    torso(n, F, [(84, 6, 9, 0), (88, 9.6, 12.6, 0), (97, 9.4, 12, 0)], olive)
    # 전술 조끼: 앞뒤 판, 어깨끈, 탄창 주머니
    v = torso(n, F, [(103, 9.8, 12.2, 0), (104, 12.2, 14.2, 0.2), (116, 13, 15.4, 0.5), (127, 12.6, 14.6, 0.5), (131, 11, 11.6, 0.2), (131.4, 8, 9, 0)], tan, 2.6)
    n.both(tube([(10.6, 7.4, 129), (8, 8.4, 137.4), (0, 9, 140), (-8, 8.4, 137), (-10, 7.4, 129)], 2.6, tand, 8, 1.8, (0, 1, 0)), w='chest')
    for y in (-8, 0, 8):
        n.add(box(4.6, 6.8, 11, tand, 1.0).move(13.6, y, 111), w=F.torso)
        n.add(box(5.2, 7.2, 3.6, tan, 0.8).move(13.9, y, 115.6), w=F.torso)
    n.add(box(4, 8, 5.6, tand, 0.8).move(13.6, 6.4, 123.6), w='chest')
    n.add([box(3, 3.6, 8, dk, 0.6).move(13.4, -8, 124.6), cyl(0.5, 8, dk, 6, 'z', 0.1).move(13.4, -8.8, 131)], w='chest')
    n.add(torus(1, 0.12, tand, 'z', 36, 8, rt=2.6).scale(10.4, 13, 1).move(0, 0, 95), w=F.torso)
    n.add(box(2, 6.4, 5.4, mat('#4A4D55', 0.7, 0.35), 0.6).move(11.4, 0, 95), w=F.torso)
    n.both(box(5, 6, 7, tand, 1).move(4.5, 13.2, 91.6), w='hips')
    sk = mat(skin, 0, 0.6)
    L = F.upper + F.fore
    arms(n, F, sk, 0.9)
    arms(n, F, blk, 1.12, 11)
    F.sleeve(n, dk, [(L - 9, 4.2, 4.0), (L - 8.6, 5.0, 4.8), (L - 1.6, 5.0, 4.8), (L - 1.2, 3, 3)])
    F.legs(n, olive, [(92, 7.4, 6.4, 0, 6), (88, 9, 8, 0, 6.8), (72, 8.8, 8.2, 0, 7.4), (F.knee + 5, 7.4, 7.0, 0.3, 7.5), (F.knee, 7.2, 6.8, 0.5, 7.5), (F.knee - 5, 7.4, 7.0, 0.2, 7.6), (30, 7.8, 7.4, -0.4, 7.7), (22, 7.4, 7.0, -0.2, 7.8), (19, 5.4, 5.2, 0, 7.8)])
    F.legs(n, dk, [(23, 4, 4, 0, 7.8), (22.4, 6.4, 6.1, 0, 7.8), (14, 5.8, 5.6, 0, 7.8), (7, 6.4, 6.0, 0.4, 7.9), (4, 6, 5.6, 0.4, 7.9)])
    F.shoes(n, dk, mat('#3A3228', 0, 0.85), 28, 12.5, 11, y=8.2, laces=mat('#4A4D55', 0, 0.7))
    for s, side in ((1, 'L'), (-1, 'R')):
        n.add(ball(6.6, mat('#3C3F47', 0.1, 0.5), (0.55, 1, 1.15), 16, 10).move(5.2, s * 7.6, F.knee - 1), w=f'shin.{side}')
    # 허벅지 총집(오른쪽)
    n.add([box(9, 4, 20, dk, 1.2).move(0, -16.6, 72), box(5, 3.4, 8, mat('#33363D', 0.4, 0.4), 0.8).rot('Y', -14).move(-1.6, -16.6, 85)], w='thigh.R')
    for z in (78, 67):
        n.add(torus(1, 0.09, dk, 'z', 24, 6, rt=1.4).scale(9.2, 8.6, 1).move(0, -7.4, z), w='thigh.R')
    F.hand(n, sk, 0.84, glove=dk)
    neck(n, F, skin)
    # 붉은 스카프
    red = mat('#C22F33', 0, 0.75)
    n.add(torus(8.6, 3.6, red, 'z', 30, 10, rt=3.4).scale(1, 1.1, 1).rot('Y', 10).move(0, 0, 142), w='chest')
    n.add(torus(8.0, 3.0, mat('#9F2429', 0, 0.75), 'z', 30, 10, rt=2.8).scale(1, 1.1, 1).rot('Y', 4).rot('X', 6).move(-0.4, 0, 146), w='chest')
    n.add(prism(smooth([(-9, 141), (9, 141), (2, 128), (-1, 126)], 1), 2.4, red, 0.8, 2, 'yz', 4).rot('Y', -10, (0, 0, 140)).move(9.8, 0, 0), w='chest')
    sw = lambda x, y, z: {'sway1.L': ease((x + 26) / 14), 'sway2.L': 1 - ease((x + 26) / 14)}
    n.add(tube(curve((-8, 3, 142), (-20, 6, 144), (-40, 8, 132), 9), [2, 3, 3.6, 4, 4.2, 4.2, 4, 3.4, 1.4], red, 10, 0.35, (0, 1, 0)), w=sw)
    c, r, h = tall_head(n, skin, jaw=0.38)
    eyes(n, h, 168.6, 7.2, 5.0, 3.4, iris='#3E4A5A', ir=1.8, lid=0.3, skin=mat(skin, 0, 0.6))
    brows(n, h, 174.4, 1.8, '#55585F', th=1.9)
    n.add(decal(h, [(-4, 155.8), (4.6, 156.6), (4.6, 155.7), (-4, 154.9)], mat('#7A3B24', 0, 0.8), 0.4, 1.4), w='head')
    n.add(decal(h, [(9.4, 163.6), (13.4, 159.8), (12.8, 159.2), (8.8, 163.0)], mat('#B5684E', 0, 0.8), 0.45, 1.4), w='head')  # 흉터
    hair, h2 = mat('#9A9DA6', 0.1, 0.45), mat('#74777F', 0.1, 0.5)
    R = (r[0] + 1.8, r[1] + 2, r[2] + 2.4)
    n.add(cap_hair(c, R, h2, lambda a: 0.5 if math.cos(a) > 0.5 else (0.15 if math.cos(a) > -0.1 else -0.42)), w='head')
    rnd = random.Random(11)
    for pitch, count, Ln, rr in ((26, 10, 9, 5.6), (44, 9, 13, 6.4), (64, 7, 16, 6.8), (84, 3, 17, 7)):
        for i in range(count):
            yaw = i / count * 360 + pitch
            p = sph(c, R, yaw, pitch)
            d = (p - c) / np.linalg.norm(p - c)
            fr = max(0, math.cos(math.radians(yaw)))
            l = Ln * rnd.uniform(0.8, 1.2)
            tip = p + d * l + np.array([-l * 0.5 * (1 - fr) + fr * 2, rnd.uniform(-7, 7), l * 0.3 - fr * l * 0.8 * (pitch < 40)])
            n.add(lock(p - d * 4, p + d * l * 0.7 + [0, 0, l * 0.3], tip, rr, hair if i % 3 else h2, 1.3, np.cross(d, [0.3, 0, 1])), w='head')


# ── 뼈대와 동작 ──
def skeleton(F, sway=None):
    arm = bpy.data.armatures.new('rig')
    ob = bpy.data.objects.new('rig', arm)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bones = {}

    def bone(name, head, tail, parent=None):
        b = arm.edit_bones.new(name)
        b.head, b.tail = Vector(head), Vector(tail)
        if parent:
            b.parent = bones[parent]
        bones[name] = b
    mid = lerp(F.hip, F.chest, 0.5)
    bone('root', (0, 0, 0), (0, 0, 10))
    bone('hips', (0, 0, F.hip), (0, 0, F.hip + 6), 'root')
    bone('spine', (0, 0, F.hip + 6), (0, 0, mid + 4), 'hips')
    bone('chest', (0, 0, mid + 4), (0, 0, F.neck), 'spine')
    bone('neck', (0, 0, F.neck), (0, 0, F.head), 'chest')
    bone('head', (0, 0, F.head), (0, 0, F.head + 30), 'neck')
    for s, side in ((1, 'L'), (-1, 'R')):
        m = np.array([1, s, 1])
        e, w = F.on_arm(F.upper) * m, F.on_arm(F.upper + F.fore) * m
        bone(f'upperarm.{side}', F.sh * m, e, 'chest')
        bone(f'forearm.{side}', e, w, f'upperarm.{side}')
        bone(f'hand.{side}', w, F.on_arm(F.upper + F.fore + 8) * m, f'forearm.{side}')
        bone(f'thigh.{side}', (0, s * F.hipy, F.hip - 2), (0.6, s * F.hipy, F.knee), 'hips')
        bone(f'shin.{side}', (0.6, s * F.hipy, F.knee), (0, s * F.hipy, F.ankle), f'thigh.{side}')
        bone(f'foot.{side}', (0, s * F.hipy, F.ankle), (F.foot, s * F.hipy, 3), f'shin.{side}')
        if sway and (sway == 'both' or s > 0):
            a, b, c = SWAY[sway]
            bone(f'sway1.{side}', np.array(a) * m, np.array(b) * m, 'head' if sway == 'both' else 'chest')
            bone(f'sway2.{side}', np.array(b) * m, np.array(c) * m, f'sway1.{side}')
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


SWAY = {'both': ((-14, 17, 166), (-20, 27, 142), (-14, 24, 108)), 'scarf': ((-8, 3, 142), (-24, 6, 141), (-40, 8, 132))}


class Animator:
    def __init__(self, rig, F):
        self.rig, self.F = rig, F
        for b in rig.pose.bones:
            b.rotation_mode = 'QUATERNION'
        rig.animation_data_create()

    def action(self, name, frames):
        """frames: [(프레임, {뼈: (rx, ry, rz)도 또는 'hips@': (x, y, z) 옮김})]. 축은 몸 기준(X 앞, Y 왼쪽, Z 위)"""
        act = bpy.data.actions.new(name)
        self.rig.animation_data.action = act
        for f, pose in frames:
            for b in self.rig.pose.bones:
                rest = b.bone.matrix_local.to_3x3()
                r = pose.get(b.name, (0, 0, 0))
                q = Matrix.Rotation(math.radians(r[2]), 3, 'Z') @ Matrix.Rotation(math.radians(r[1]), 3, 'Y') @ Matrix.Rotation(math.radians(r[0]), 3, 'X')
                b.rotation_quaternion = (rest.inverted() @ q @ rest).to_quaternion()
                b.keyframe_insert('rotation_quaternion', frame=f)
                if b.name in ('hips', 'root'):
                    b.location = rest.inverted() @ Vector(pose.get(b.name + '@', (0, 0, 0)))
                    b.keyframe_insert('location', frame=f)
        tr = self.rig.animation_data.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, int(frames[0][0]), act)
        st.name = name
        tr.mute = True
        self.rig.animation_data.action = None
        for b in self.rig.pose.bones:
            b.rotation_quaternion = (1, 0, 0, 0)
            b.location = (0, 0, 0)

    def all(self):
        F = self.F
        leg = F.hip / 48
        # 팔은 A 포즈에서 몸 옆으로: 왼팔은 X축 둘레 -30° 정도(바깥 → 아래)
        down = lambda k=30: {'upperarm.L': (-k, 0, 0), 'upperarm.R': (k, 0, 0)}

        def merge(*ds):
            out = {}
            for d in ds:
                out.update(d)
            return out
        idle = []
        for f in range(0, 61, 10):
            s = math.sin(TAU * f / 60)
            idle.append((f, merge(down(30 + s), {
                'hips@': (0, 0, -1.2 * leg - s * 0.5), 'spine': (0, 1.4 + s * 0.8, 0), 'chest': (0, 1 - s * 1.2, 0), 'head': (0, -1 + s * 1.0, 0),
                'thigh.L': (3, -9, 6), 'thigh.R': (-3, 7, -6), 'shin.L': (0, 10, 0), 'shin.R': (0, 10, 0), 'foot.L': (0, -1, 0), 'foot.R': (0, -17, 0),
                'forearm.L': (0, -18, 0), 'forearm.R': (0, -18, 0)})))
        self.action('idle', idle)
        run = []
        N = 24
        for i in range(0, 13):
            f = i * 2
            p = TAU * f / N
            pose = {'hips@': (0, 0, (-2.2 + 3.4 * abs(math.sin(p + 0.5))) * leg), 'hips': (3 * math.sin(p), 9, 7 * math.sin(p)), 'spine': (-2 * math.sin(p), 5, -6 * math.sin(p)), 'chest': (0, 3, -6 * math.sin(p)), 'head': (0, -13, 5 * math.sin(p))}
            for side, ph in (('L', 0), ('R', math.pi)):
                q = p + ph
                swing = math.sin(q)          # +: 앞으로
                lift = max(0, math.cos(q))   # 앞으로 나가는 동안 무릎을 접는다
                pose[f'thigh.{side}'] = (0, -46 * swing - 12, 0)
                pose[f'shin.{side}'] = (0, 18 + 78 * lift ** 1.2 + 12 * max(0, -swing), 0)
                pose[f'foot.{side}'] = (0, 12 * lift - 10 * max(0, swing) + 24 * max(0, -swing), 0)
                sg = 1 if side == 'L' else -1
                pose[f'upperarm.{side}'] = (-32 * sg, 44 * swing, 0)
                pose[f'forearm.{side}'] = (0, -70 + 14 * swing, 0)
            run.append((f, pose))
        self.action('run', run)
        jump = [(f, merge(down(12 + 3 * k), {'hips': (0, 6, 0), 'spine': (0, 5, 0), 'head': (0, -8, 0), 'thigh.L': (4, -62 + 5 * k, 6), 'shin.L': (0, 84 - 6 * k, 0), 'foot.L': (0, 18, 0),
                                             'thigh.R': (-4, 14 - 5 * k, -4), 'shin.R': (0, 46 + 8 * k, 0), 'foot.R': (0, 34, 0), 'forearm.L': (0, -40, 0), 'forearm.R': (0, -40, 0)})) for f, k in ((0, 0), (12, 1), (24, 0))]
        self.action('jump', jump)
        # 슬라이딩: 엉덩이를 낮추고 몸을 뒤로 젖혀 한 다리를 뻗는다
        drop = -(F.hip - 17)
        slide = [(f, merge(down(20), {'hips@': (-4, 0, drop + k), 'hips': (0, -38, 0), 'spine': (0, 8, 0), 'chest': (0, 10, 0), 'head': (0, 20, 0),
                                              'thigh.L': (4, -46, 4), 'shin.L': (0, 8 + 3 * k, 0), 'foot.L': (0, -8, 0), 'thigh.R': (-8, -76, -8), 'shin.R': (0, 104, 0), 'foot.R': (0, 10, 0),
                                              'forearm.L': (0, -30, 0), 'forearm.R': (0, -30, 0)})) for f, k in ((0, 0), (6, 1), (12, 0))]
        self.action('slide', slide)
        # 쓰러짐: 뒤로 넘어져 등을 대고 눕는다(한 번 튕김)
        lie = 7 if F.hip < 60 else 9
        head_up = 0 if F.hip < 60 else 8
        flat = 71 if F.hip < 60 else 90  # 머리가 큰 캐릭터는 뒤통수가 바닥에 닿는 각도까지만 눕는다
        keys = [(0, 0, 0), (5, 0.15, 0.12), (11, 0.58, 0.5), (16, 0.98, 1.0), (19, 0.9, 0.92), (23, 1, 1.0), (30, 1, 1.0)]
        death = []
        for f, a, k in keys:
            kk = ease(k)
            death.append((f, merge(down(30 - 50 * kk), {
                'root': (0, -a * flat, 0), 'root@': (0, 0, lie * kk), 'hips': (0, 8 * math.sin(k * math.pi), 0), 'spine': (0, 10 * math.sin(k * math.pi), 0),
                'neck': (0, head_up * kk * 0.4, 0), 'head': (0, -14 * math.sin(k * math.pi) + head_up * kk * 0.6, 12 * kk),
                'thigh.L': (12 * kk, -34 * math.sin(k * math.pi * 0.8) - 8 * kk, 0), 'shin.L': (0, 40 * math.sin(k * math.pi * 0.85) + 10 * kk, 0),
                'thigh.R': (-14 * kk, -20 * kk, 0), 'shin.R': (0, 34 * kk, 0), 'foot.L': (0, 24 * kk, 10 * kk), 'foot.R': (0, 20 * kk, -10 * kk),
                'forearm.L': (0, -24, 0), 'forearm.R': (0, -14, 0)})))
        self.action('death', death)
        # 승리: 팔을 번쩍 들고 엉덩이를 흔들며 다리를 번갈아 든다
        up = 74 if F.hip < 60 else 112
        win = []
        for i in range(0, 13):
            f = i * 2
            p = TAU * f / 24
            s = math.sin(p)
            win.append((f, {'hips@': (0, 2.5 * s, 1.5 * abs(s) - 2), 'hips': (6 * s, 0, 8 * s), 'spine': (-7 * s, -6, -4 * s), 'chest': (-4 * s, -8, 0), 'head': (8 * s, -10, 0),
                            'upperarm.L': (up + 10 * s, 0, -10), 'upperarm.R': (-up + 10 * s, 0, 10), 'forearm.L': (16 + 14 * s, 0, 0), 'forearm.R': (-16 + 14 * s, 0, 0),
                            'thigh.L': (6, -34 * max(0, s) - 4, 6), 'shin.L': (0, 60 * max(0, s) + 6, 0), 'thigh.R': (-6, -34 * max(0, -s) - 4, -6), 'shin.R': (0, 60 * max(0, -s) + 6, 0), 'foot.L': (0, 10 * max(0, s), 0), 'foot.R': (0, 10 * max(0, -s), 0)}))
        self.action('victory', win)


CHARACTERS = {
    'earth-arrow': (earth_arrow, CHIBI, None, '#FFF1DF'), 'earth-pizza': (earth_pizza, CHIBI, None, '#FFC928'),
    'isb-agent-1': (isb_agent_1, CHIBI, None, '#F3C29B'), 'isb-agent-2': (isb_agent_2, CHIBI, None, '#F3C29B'),
    'codename-x': (codename_x, TALL, None, None), 'codename-v': (codename_v, TALL, 'both', None),
    'codename-r': (codename_r, TALL, None, None), 'sirius-k': (sirius_k, TALL, 'scarf', None),
}


def main(out, ids):
    for cid in ids or CHARACTERS:
        make, dims, sway, hand = CHARACTERS[cid]
        reset()
        bpy.context.scene.render.fps = 30
        F = Fig(**dims)
        n = Node('body')
        make(n, F)
        if hand:
            F.hand(n, mat(hand, 0, 0.6), 1.0)
        rig = skeleton(F, sway)
        finish(n, rig, reach=26, dark=0.38)
        rig['fig'] = {'shoulder': F.shoulder, 'upper': F.upper, 'fore': F.fore, 'head': F.head, 'hip': F.hip, 'top': float(max(p.v[:, 2].max() for p in n.pieces))}
        Animator(rig, F).all()
        path = os.path.join(out, f'{cid}.glb')
        export(path, True)
        print(f'## {cid}: {tris(n)} tris, {os.path.getsize(path) // 1024} KB', flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
