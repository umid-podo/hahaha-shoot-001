"""Blender(bpy)로 게임 모델을 만들 때 함께 쓰는 도형·재질·뼈대·내보내기 도구.

좌표(Blender): 앞이 +X, 위가 +Z, 왼쪽이 +Y. glTF로 내보내면 게임(three.js) 좌표(앞 +X, 위 +Y, 오른쪽 +Z)가 된다.
단위는 게임 단위 그대로(1 = 경기장 1px). 겉모습은 텍스처 없이 재질 색 + 꼭짓점 색(그늘, AO)으로 낸다.
"""
import math
import random
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

TAU = math.tau


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


# ── 재질 ──
MATS = {}


def srgb(hex_):
    h = hex_.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def mat(color, metal=0.0, rough=0.7, emissive=None, strength=1.0, alpha=1.0, name=None):
    """색·성질이 같은 재질은 하나만. name을 주면 게임에서 그 이름으로 찾아 바꿀 수 있다."""
    key = (color, metal, rough, emissive, strength, alpha, name)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(name or f'm{len(MATS)}')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emissive:
        b.inputs['Emission Color'].default_value = (*srgb(emissive), 1)
        b.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    MATS[key] = m
    return m


# ── 도형 조각: 꼭짓점·면·재질. 옮기고 돌리고 뒤집어 Node에 넣는다 ──
class Piece:
    def __init__(self, verts, faces, material):
        self.v = np.asarray(verts, float).reshape(-1, 3)
        self.f = [list(f) for f in faces]
        self.m = material

    def copy(self):
        return Piece(self.v.copy(), self.f, self.m)

    def move(self, x=0, y=0, z=0):
        self.v = self.v + [x, y, z]
        return self

    def xf(self, matrix):
        m = np.array(matrix)
        self.v = self.v @ m[:3, :3].T + m[:3, 3]
        if np.linalg.det(m[:3, :3]) < 0:
            self.f = [f[::-1] for f in self.f]
        return self

    def rot(self, axis, deg, at=(0, 0, 0)):
        t = Matrix.Translation(Vector(at))
        return self.xf(t @ Matrix.Rotation(math.radians(deg), 4, axis) @ t.inverted())

    def scale(self, x, y=None, z=None):
        y = x if y is None else y
        z = x if z is None else z
        return self.xf(Matrix.Diagonal((x, y, z, 1)))

    def mirror(self):
        """좌우(Y) 뒤집은 사본"""
        return self.copy().scale(1, -1, 1)

    def deform(self, fn):
        self.v = np.array([fn(*p) for p in self.v])
        return self


def _from_bm(bm, material):
    bm.verts.index_update()
    p = Piece([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], material)
    bm.free()
    return p


def _split_long(bm, maxlen):
    for _ in range(6):
        es = [e for e in bm.edges if e.calc_length() > maxlen]
        if not es:
            break
        bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)


def box(w, d, h, material, bevel=1.0, seg=2, taper=(1, 1), shift=(0, 0), maxlen=None):
    """w(X)×d(Y)×h(Z) 상자. taper: 윗면 크기 배율(x, y), shift: 윗면을 밀기, bevel: 모서리 둥글림"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        up = v.co.z > 0
        v.co.x *= w * (taper[0] if up else 1)
        v.co.y *= d * (taper[1] if up else 1)
        v.co.z *= h
        if up:
            v.co.x += shift[0]
            v.co.y += shift[1]
    if bevel:
        b = min(bevel, 0.45 * min(w, d, h))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    if maxlen:
        _split_long(bm, maxlen)
    return _from_bm(bm, material)


def prism(poly, depth, material, bevel=0.0, seg=2, plane='xz', maxlen=None):
    """2D 다각형을 두께 depth로 뽑는다(가운데가 0). plane 'xz': 옆모습(두께 Y), 'xy': 위에서 본 모양(두께 Z), 'yz': 앞모습(두께 X)"""
    area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
    if area < 0:
        poly = poly[::-1]
    bm = bmesh.new()
    lo = [bm.verts.new((a, b, -depth / 2)) for a, b in poly]
    hi = [bm.verts.new((a, b, depth / 2)) for a, b in poly]
    n = len(poly)
    caps = [bm.faces.new(lo[::-1]), bm.faces.new(hi)]
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    if bevel:
        es = {e for f in caps for e in f.edges}
        bmesh.ops.bevel(bm, geom=list(es), offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    if maxlen:
        _split_long(bm, maxlen)
    p = _from_bm(bm, material)
    if plane == 'xz':
        p.xf(Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    elif plane == 'yz':
        p.xf(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    return p


def ring(center, ru, rv, n=20, u=(1, 0, 0), v=(0, 1, 0), p=2.0, start=0.0):
    """둥근(p=2)~네모진(p>2) 고리 한 줄"""
    c, u, v = np.array(center, float), np.array(u, float), np.array(v, float)
    out = []
    for i in range(n):
        a = start + TAU * i / n
        ca, sa = math.cos(a), math.sin(a)
        r = (abs(ca) ** p + abs(sa) ** p) ** (-1 / p)
        out.append(c + u * ru * ca * r + v * rv * sa * r)
    return out


def loft(rings, material, caps=(True, True)):
    """고리들을 이어 붙인 매끈한 겉면"""
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    for end, on in ((0, caps[0]), (len(rings) - 1, caps[1])):
        if not on:
            continue
        verts.append(np.mean(rings[end], axis=0))
        c = len(verts) - 1
        for i in range(n):
            j = (i + 1) % n
            a, b = end * n + i, end * n + j
            faces.append((c, b, a) if end == 0 else (c, a, b))
    p = Piece(verts, faces, material)
    # 뒤집힌 겉면이면 바로잡는다(부피의 부호로 판단)
    vol = 0
    for f in p.f:
        a = p.v[f[0]]
        for i in range(1, len(f) - 1):
            vol += np.dot(a, np.cross(p.v[f[i]], p.v[f[i + 1]]))
    if vol < 0:
        p.f = [f[::-1] for f in p.f]
    return p


def lathe(profile, material, n=24, axis='x', caps=(True, True)):
    """(축 위치, 반지름) 목록을 축 둘레로 돌린 몸. 각진 곳은 같은 점을 두 번 쓰지 않아도 내보낼 때 각도로 나뉜다"""
    e = np.eye(3)
    i = 'xyz'.index(axis)
    u, v = e[(i + 1) % 3], e[(i + 2) % 3]
    return loft([ring(e[i] * a, max(r, 1e-3), max(r, 1e-3), n, u, v) for a, r in profile], material, caps)


def cyl(r, length, material, n=20, axis='x', bevel=0.6, r2=None):
    """가운데가 원점인 원기둥(끝이 살짝 깎임). r은 - 쪽, r2는 + 쪽 반지름"""
    r2 = r if r2 is None else r2
    b = min(bevel, length * 0.45, max(min(r, r2), 0.01) * 0.5)
    h = length / 2
    return lathe([(-h, r - b), (-h + b, r), (h - b, r2), (h, r2 - b)], material, n, axis)


def pipe(r, inner, length, material, n=20, axis='x', depth=None, bore=None):
    """앞(+축)이 뚫린 관. 돌려주는 목록: 관, 안쪽 바닥"""
    h = length / 2
    depth = length * 0.5 if depth is None else depth
    a = lathe([(-h, r * 0.94), (-h + r * 0.06, r), (h - r * 0.08, r), (h, r * 0.92), (h, inner), (h - depth, inner)], material, n, axis, (True, False))
    b = lathe([(h - depth, inner), (h - depth + 0.01, 0.01)], bore or mat('#060708', 0.2, 0.9), n, axis, (False, False))
    b.f = [f[::-1] for f in b.f] if _facing(b, 'xyz'.index(axis)) < 0 else b.f
    return [a, b]


def _facing(p, i):
    f = p.f[0]
    return np.cross(p.v[f[1]] - p.v[f[0]], p.v[f[2]] - p.v[f[0]])[i]


def torus(r, t, material, axis='x', n=28, m=10, arc=TAU, start=0.0, rt=None):
    """반지름 r, 굵기 t(rt: 축 방향 굵기)인 고리. arc<TAU면 활 모양"""
    rt = t if rt is None else rt
    e = np.eye(3)
    i = 'xyz'.index(axis)
    ax, u, v = e[i], e[(i + 1) % 3], e[(i + 2) % 3]
    full = arc >= TAU - 1e-6
    rings = []
    for k in range(n + (0 if full else 1)):
        a = start + arc * k / n
        d = u * math.cos(a) + v * math.sin(a)
        rings.append(ring(d * r, t, rt, m, d, ax))
    if full:
        rings.append(rings[0])
    return loft(rings, material, (not full, not full))


def ball(r, material, scale=(1, 1, 1), n=20, m=12):
    rings = []
    for k in range(m + 1):
        a = -math.pi / 2 + math.pi * k / m
        rr = max(math.cos(a) * r, 1e-3)
        rings.append(ring((0, 0, math.sin(a) * r * scale[2]), rr * scale[0], rr * scale[1], n))
    return loft(rings, material, (True, True))


def tube(points, radii, material, n=10, flat=1.0, side=(0, 1, 0), caps=(True, True), p=2.0):
    """점들을 잇는 관(머리카락·전선·손가락·손잡이). radii: 점마다 반지름, flat: side 방향 굵기 배율"""
    pts = [np.array(q, float) for q in points]
    if not hasattr(radii, '__len__'):
        radii = [radii] * len(pts)
    ref = np.array(side, float)
    rings = []
    for i, c in enumerate(pts):
        t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        t /= np.linalg.norm(t) + 1e-9
        s = ref - t * np.dot(ref, t)
        if np.linalg.norm(s) < 1e-4:
            s = np.cross(t, [0, 0, 1] if abs(t[2]) < 0.9 else [1, 0, 0])
        s /= np.linalg.norm(s)
        ref = s
        rings.append(ring(c, max(radii[i], 1e-3) * flat, max(radii[i], 1e-3), n, s, np.cross(t, s), p))
    return loft(rings, material, caps)


def curve(p0, p1, p2, n=8):
    """2차 베지어 곡선의 점들"""
    a, b, c = (np.array(q, float) for q in (p0, p1, p2))
    return [a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t for t in np.linspace(0, 1, n)]


def smooth(poly, it=2):
    """다각형 모서리를 둥글린다(Chaikin)"""
    for _ in range(it):
        out = []
        for i in range(len(poly)):
            a, b = np.array(poly[i], float), np.array(poly[(i + 1) % len(poly)], float)
            out += [tuple(a * 0.75 + b * 0.25), tuple(a * 0.25 + b * 0.75)]
        poly = out
    return poly


def ellipse(cx, cy, rx, ry, n=24, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    out = []
    for i in range(n):
        a = TAU * i / n
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((cx + x * c - y * s, cy + x * s + y * c))
    return out


def bvh_of(pieces):
    verts, faces = [], []
    for p in pieces:
        o = len(verts)
        verts += [tuple(q) for q in p.v]
        faces += [[i + o for i in f] for f in p.f]
    return BVHTree.FromPolygons(verts, faces)


def decal(target, poly, material, lift=0.4, step=3.0, axis='x', sign=1, far=400):
    """
    2D 도형을 겉면(target: Piece 목록)에 얇게 붙인다(얼굴·넥타이·깃·무늬).
    axis 'x' sign 1: 앞에서 본 (y, z), 'y': 옆에서 본 (x, z), 'z': 위에서 본 (x, y).
    """
    tree = target if isinstance(target, BVHTree) else bvh_of(target)
    i = 'xyz'.index(axis)
    others = [k for k in range(3) if k != i]
    border = []
    for k in range(len(poly)):
        a, b = np.array(poly[k], float), np.array(poly[(k + 1) % len(poly)], float)
        cuts = max(1, int(np.linalg.norm(b - a) / step))
        border += [tuple(a + (b - a) * t / cuts) for t in range(cuts)]
    xs, ys = [p[0] for p in border], [p[1] for p in border]
    pts = [Vector(p) for p in border]
    gx = min(xs) + step * 0.6
    while gx < max(xs):
        gy = min(ys) + step * 0.6
        while gy < max(ys):
            if _inside(border, gx, gy, step * 0.45):
                pts.append(Vector((gx, gy)))
            gy += step
        gx += step
    n = len(border)
    v2, _, f2, *_ = delaunay_2d_cdt(pts, [(k, (k + 1) % n) for k in range(n)], [], 1, 1e-4)
    d = np.zeros(3)
    d[i] = -sign
    top, bad = [], set()
    for k, q in enumerate(v2):
        o = np.zeros(3)
        o[others[0]], o[others[1]] = q[0], q[1]
        o[i] = sign * far
        hit, nor, _, _ = tree.ray_cast(Vector(o), Vector(d))
        if hit is None:
            near = tree.find_nearest(Vector((*(o * [0 if j == i else 1 for j in range(3)]),)))
            hit, nor = near[0], near[1]
        nn = np.array(nor)
        if nn[i] * sign < 0:
            nn = -nn
        top.append(np.array(hit) + nn * lift)
    verts = list(top)
    faces = []
    for f in f2:
        f = list(f)
        a, b, c = (top[k] for k in f[:3])
        faces.append(f if np.cross(b - a, c - a)[i] * sign > 0 else f[::-1])
    # 가장자리를 안쪽으로 접어 넣어 두께가 있어 보이게 한다
    edges = {}
    for f in faces:
        for k in range(len(f)):
            e = (f[k], f[(k + 1) % len(f)])
            edges[e] = 1
    rim = {}
    for (a, b) in list(edges):
        if (b, a) in edges:
            continue
        for k in (a, b):
            if k not in rim:
                rim[k] = len(verts)
                verts.append(top[k] - np.array([sign * (lift * 2.2 + 0.2) if j == i else 0 for j in range(3)]))
        faces.append([b, a, rim[a], rim[b]])
    return Piece(verts, faces, material)


def _inside(poly, x, y, margin):
    c = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
        if math.hypot(x - x1, y - y1) < margin:
            return False
    return c


# ── Node: glTF 노드 하나(메시 하나). 조각을 모아 만든다 ──
class Node:
    def __init__(self, name, parent=None, at=(0, 0, 0), props=None):
        self.name, self.parent, self.at = name, parent, at
        self.pieces, self.weights = [], []
        self.props = props or {}
        self.kids = []
        if parent:
            parent.kids.append(self)

    def add(self, *pieces, w=None):
        """w: 뼈 이름(통째로) 또는 (x, y, z) → {뼈: 무게} 함수"""
        for p in pieces:
            if isinstance(p, (list, tuple)):
                self.add(*p, w=w)
            else:
                self.pieces.append(p)
                self.weights.append(w)
        return self

    def both(self, *pieces, w=None):
        """좌우 양쪽에"""
        for p in pieces:
            if isinstance(p, (list, tuple)):
                self.both(*p, w=w)
            else:
                self.add(p, w=w)
                self.add(p.mirror(), w=w)
        return self

    def world(self):
        o = np.array(self.at, float)
        return o + self.parent.world() if self.parent else o

    def all(self):
        return [self] + [n for k in self.kids for n in k.all()]


def ao_field(entries, rays=40, reach=30.0, dark=0.42, ground=False):
    """꼭짓점마다 그늘(0~1)을 계산하는 함수를 돌려준다. entries: [(Piece, 원점)]"""
    verts, faces = [], []
    for p, o in entries:
        b = len(verts)
        verts += [tuple(q + o) for q in p.v]
        faces += [[i + b for i in f] for f in p.f]
    if ground:
        b = len(verts)
        verts += [(-5000, -5000, 0), (5000, -5000, 0), (5000, 5000, 0), (-5000, 5000, 0)]
        faces.append([b, b + 1, b + 2, b + 3])
    tree = BVHTree.FromPolygons(verts, faces)
    rnd = random.Random(7)
    dirs = []
    for k in range(rays):  # 반구에 고르게(코사인 무게)
        r = math.sqrt((k + 0.5) / rays)
        a = k * 2.399963 + rnd.random() * 0.2
        dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r)))

    def at(pos, nor):
        n = Vector(nor)
        t = n.orthogonal().normalized()
        b = n.cross(t)
        o = Vector(pos) + n * (reach * 0.012 + 0.02)
        hit = 0.0
        for x, y, z in dirs:
            h = tree.ray_cast(o, t * x + b * y + n * z, reach)
            if h[0] is not None:
                hit += 1 - (h[3] / reach) ** 1.0 * 0.8
        return 1 - (1 - dark) * min(1.0, hit / rays * 1.25)
    return at


def build(node, arm=None, ao=None, angle=38.0):
    """Node를 Blender 오브젝트로(재질별 면, 부드러운 면, 그늘 꼭짓점 색, 뼈 무게)"""
    me = bpy.data.meshes.new(node.name)
    ob = bpy.data.objects.new(node.name, me)
    bpy.context.collection.objects.link(ob)
    verts, faces, mats, fm = [], [], [], []
    for p in node.pieces:
        o = len(verts)
        verts += [tuple(v) for v in p.v]
        if p.m not in mats:
            mats.append(p.m)
        mi = mats.index(p.m)
        faces += [[i + o for i in f] for f in p.f]
        fm += [mi] * len(p.f)
    if verts:
        me.from_pydata(verts, [], faces)
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', fm)
        me.polygons.foreach_set('use_smooth', [True] * len(faces))
        me.update()
        if arm:
            groups = {}
            k = 0
            for p, w in zip(node.pieces, node.weights):
                for q in p.v:
                    ws = {w: 1.0} if isinstance(w, str) else w(*q)
                    for bone, val in ws.items():
                        if val > 0.001:
                            g = groups.get(bone) or groups.setdefault(bone, ob.vertex_groups.new(name=bone))
                            g.add([k], val, 'REPLACE')
                    k += 1
        me.set_sharp_from_angle(angle=math.radians(angle))
        if ao:
            col = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
            o = node.world()
            vals = []
            for v in me.vertices:
                a = ao(np.array(v.co) + o, v.normal)
                vals += [a, a, a, 1]
            col.data.foreach_set('color', vals)
            me.color_attributes.active_color = col
            me.color_attributes.render_color_index = 0
    ob.location = node.at
    for k, v in node.props.items():
        ob[k] = v
    if arm:
        ob.parent = arm
        ob.modifiers.new('arm', 'ARMATURE').object = arm
    for kid in node.kids:
        build(kid, None, ao, angle).parent = ob
    return ob


def finish(root, arm=None, reach=30.0, dark=0.42, rays=40, ground=False, angle=38.0):
    ao = ao_field([(p, n.world()) for n in root.all() for p in n.pieces], rays, reach, dark, ground)
    return build(root, arm, ao, angle)


def tris(root):
    return sum(len(f) - 2 for n in root.all() for p in n.pieces for f in p.f)


def export(path, animations=False):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_extras=True,
        export_animations=animations, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=2,
        export_optimize_animation_size=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_tangents=False, export_texcoords=False, export_def_bones=False, export_skins=True, export_cameras=False, export_lights=False,
    )
