"""총·손 기본 도형(shapes.mjs가 뽑은 JSON)을 다듬어 guns.glb로 내보낸다.

실행: python guns.py <shapes.mjs가 만든 JSON> <내보낼 폴더>
총: 겹친 점을 잇고, 각진 모서리를 깎고, 깎인 모서리는 닳은 듯 밝게, 틈새는 그늘지게 꼭짓점 색을 칠한다.
손: 손바닥과 손가락을 한 덩어리로 다시 짜고(복셀 리메시) 매끈하게 다듬는다.
색은 1보다 밝은 닳은 모서리를 담으려고 절반 값으로 저장한다(refine.js에서 두 배로 읽는다).
"""
import json
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403


def solid(shape):
    """JSON 도형 → 이음매를 이은 bmesh(게임 좌표 그대로)"""
    bm = bmesh.new()
    p = shape['position']
    vs = [bm.verts.new(p[i:i + 3]) for i in range(0, len(p), 3)]
    ix = shape['index']
    for i in range(0, len(ix), 3):
        try:
            bm.faces.new((vs[ix[i]], vs[ix[i + 1]], vs[ix[i + 2]]))
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=2e-3)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=1e-3)
    if Matrix([shape['matrix'][i::4] for i in range(4)]).determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.normal_update()
    return bm


def bevel(bm):
    """평평한 면을 합친 뒤 40도 넘게 꺾인 모서리를 깎는다. 깎아서 생긴 면 번호를 돌려준다"""
    size = [max(v.co[k] for v in bm.verts) - min(v.co[k] for v in bm.verts) for k in range(3)]
    small, big = min(size), max(size)
    if small < 0.12:
        return set()
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=list(bm.verts), edges=list(bm.edges))
    es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40)]
    new = set()
    if es:
        w = min(0.16, small * 0.16)
        out = bmesh.ops.bevel(bm, geom=es, offset=w, segments=2 if big > 5 else 1, profile=0.5, affect='EDGES', clamp_overlap=True)
        bm.faces.index_update()
        new = {f.index for f in out['faces']}
    bm.normal_update()
    return new


def add(name, bm, shape, count, worn, ao, wear):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob['key'], ob['count'] = name, count
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(50))
    shade = [ao(np.array(v.co), v.normal) for v in me.vertices]
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    vals = []
    for f in me.polygons:
        k = wear if f.index in worn else 1.0
        for i in f.loop_indices:
            a = min(1.0, shade[me.loops[i].vertex_index] * k * 0.5)
            vals += [a, a, a, 1]
    col.data.foreach_set('color', vals)
    me.color_attributes.active_color = col
    me.color_attributes.render_color_index = 0
    ob.modifiers.new('normals', 'WEIGHTED_NORMAL').keep_sharp = True
    # 게임 좌표(위 +Y)를 Blender 좌표(위 +Z)로 돌려 두면 내보낼 때 제자리로 돌아온다. 도형은 메시의 자기 좌표로 저장한다
    turn = Matrix.Rotation(math.radians(90), 4, 'X')
    local = Matrix([shape['matrix'][i::4] for i in range(4)]).inverted() if shape else Matrix()
    me.transform(turn @ local)
    if local.determinant() < 0:
        me.flip_normals()


def piece_of(bm):
    bm.verts.index_update()
    return Piece([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], None)


def hand(name, shapes):
    """손가락·손바닥을 한 덩어리로"""
    bm = bmesh.new()
    for s in shapes:
        part = solid(s)
        me = bpy.data.meshes.new('t')
        part.to_mesh(me)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        part.free()
    me = bpy.data.meshes.new('hand')
    bm.to_mesh(me)
    ob = bpy.data.objects.new('hand', me)
    bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', 0.17
    m = ob.modifiers.new('s', 'SMOOTH')
    m.factor, m.iterations = 0.5, 5
    ob.modifiers.new('d', 'DECIMATE').ratio = 0.11
    out = bmesh.new()
    out.from_object(ob, bpy.context.evaluated_depsgraph_get())
    bpy.data.objects.remove(ob)
    out.normal_update()
    add(name, out, None, 0, set(), ao_field([(piece_of(out), np.zeros(3))], 40, 2.6, 0.45), 1)


def main(src, out):
    reset()
    total = 0
    for name, shapes in json.load(open(src)).items():
        if name.startswith(('grip-', 'support-')):
            hand(name, shapes)
            continue
        bms = [solid(s) for s in shapes]
        worn = [bevel(b) for b in bms]
        ao = ao_field([(piece_of(b), np.zeros(3)) for b in bms], 28, 5.0, 0.35)
        for i, (b, s) in enumerate(zip(bms, shapes)):
            add(f'{name}:{i}', b, s, s['count'], worn[i], ao, 1 if s['glow'] else 1.9 if s['metal'] > 0.4 else 1.4)
        total += sum(len(b.faces) for b in bms)
    print('## faces', total)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'guns.glb'), export_format='GLB', export_yup=True, export_apply=True, export_extras=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=False, export_materials='NONE', export_animations=False)


if __name__ == '__main__':
    main(*sys.argv[1:3])
