"""응원봉. 실행: blender --background --python blender/lightstick.py

공식 이미지의 정면 치수(가운데 u=165, 위 v=45, 아래 v=797)를 따른다.
유리는 휴대폰에서도 가볍도록 굴절 대신 반투명과 세로 결로 표현한다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403

CU = 165
DOME = [(120, 32), (150, 39), (180, 55), (205, 82), (222, 116), (232, 135), (245, 137), (290, 133), (320, 115), (347, 88)]
HANDLE = [(381, 80), (390, 73), (410, 64), (445, 55), (500, 49), (600, 45), (700, 42.5), (790, 41), (797, 38)]
FLUTES = 12


def glass(name, color, alpha, emit, roughness=0.08):
    m = plain(name, color, roughness, 0.0, emit)
    next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Alpha"].default_value = alpha
    m.surface_render_method = "BLENDED"
    return m


def dome(sp, shrink=0.0, seg=96):
    rings = []
    for v, r in catmull(DOME, 4):
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            rr = (r - shrink) * (0.955 + 0.045 * abs(math.sin(a * FLUTES / 2)) ** 0.6)
            ring.append(sp.to(CU + math.cos(a) * rr, v, math.sin(a) * rr))
        rings.append(ring)
    return rings_to_mesh("dome", rings)


def petal(sp, angle):
    """바깥으로 벌어진 꽃잎 하나"""
    rows, n = [], 9
    for i in range(n):
        t = i / (n - 1)
        width = 19 * math.sin(math.pi * min(1, 0.12 + t * 0.86)) ** 0.75 + 0.6
        reach, v = 8 + 50 * t ** 0.9, 97 - 48 * t ** 1.25
        rows.append([(reach - 5 * (1 - (j / 4 - 1) ** 2), (j / 4 - 1) * width, v) for j in range(9)])
    ca, sa = math.cos(angle), math.sin(angle)
    verts = [sp.to(CU + x * ca - y * sa, v, x * sa + y * ca) for row in rows for x, y, v in row]
    faces = [(i * 9 + j, i * 9 + j + 1, (i + 1) * 9 + j + 1, (i + 1) * 9 + j) for i in range(n - 1) for j in range(8)]
    ob = mesh_object("petal", verts, faces)
    modifier(ob, "SOLIDIFY", thickness=0.055, offset=0)
    modifier(ob, "SUBSURF", levels=1)
    return ob


def lettering(sp, text, v, radius, size):
    """띠를 따라 휜 글자"""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.align_y = text, size * SCALE, "CENTER", "CENTER"
    curve.space_character, curve.extrude, curve.resolution_u = 1.15, 0.012, 2
    ob = bpy.data.objects.new("text", curve)
    bpy.context.collection.objects.link(ob)
    select_only(ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    mid = sp.to(CU, v).z
    for vert in ob.data.vertices:
        x, y, z = vert.co
        a, r = x / (radius * SCALE), radius * SCALE + z
        vert.co = (math.sin(a) * r, -math.cos(a) * r, mid + y)
    return ob


def star(sp, grow, lift):
    """손잡이의 굽은 면에 얹은 네 갈래 별"""
    rows = catmull(HANDLE, 8)

    def on_handle(u, v, h):
        a, b = next(((a, b) for a, b in zip(rows, rows[1:]) if a[0] <= v <= b[0]), (rows[0], rows[1]))
        r = a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0])
        return sp.to(u, v, math.sqrt(r * r - (u - CU) ** 2) + h)
    n, steps, verts, faces = 64, 6, [on_handle(CU, 448, lift)], []
    for s in range(1, steps + 2):
        t = min(1, s / steps)
        for k in range(n):
            a = 2 * math.pi * k / n
            r = (6.5 + 21 * abs(math.cos(2 * a)) ** 3.2) * grow * t
            verts.append(on_handle(CU + math.cos(a) * r * 0.72, 448 - math.sin(a) * r, lift if s <= steps else -2))
    faces += [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
    faces += [(1 + s * n + k, 1 + s * n + (k + 1) % n, 1 + (s + 1) * n + (k + 1) % n, 1 + (s + 1) * n + k)
              for s in range(steps) for k in range(n)]
    return mesh_object("star", verts, faces)


def build():
    reset()
    sp = Space(CU, 421)
    white = plain("handle", "#f7f6f8", 0.32, emit=0.3)
    line = plain("line", "#d9cfd8", 0.4)
    collar = plain("collar", "#e9e6ec", 0.2, emit=0.15)
    clear = glass("glass", "#ffe6f1", 0.3, 0.25)
    edge = glass("edge", "#ffffff", 0.45, 0.25)
    rose = glass("rose", "#ff5f93", 0.8, 0.22)
    ruby = plain("ruby", "#e8416f", 0.12, emit=0.25)
    glow = glass("glow", "#ffc4de", 0.3, 0.8, 0.6)
    # 사이트에서는 바로 옆에 분홍 조명이 있어서, 빛을 덜 받게 해야 하얗게 날아가지 않는다
    next(n for n in glow.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.05, 0.02, 0.035, 1)
    glitter = plain("glitter", "#ffffff", 0.2, 0.6, emit=0.7)

    solid = [
        paint(loft(sp, CU, HANDLE, 1.0), white),
        paint(loft(sp, CU, [(346, 82), (348, 86), (378, 86), (381, 82)], 1.0, seg=64), collar),
        paint(loft(sp, CU, [(738, 42.6), (740, 42.6)], 1.0), line),
        paint(lettering(sp, "RESCENE", 364, 86.2, 21), line),
    ]
    solid.append(paint(star(sp, 1.16, 0.7), line))
    solid.append(paint(star(sp, 1.0, 2.2), white))
    solid.append(paint(loft(sp, CU, [(99, 26), (102, 34), (110, 36), (118, 34), (121, 28)], 1.0), ruby))
    for ob in solid[3:6]:
        for p in ob.data.polygons:
            p.use_smooth = False

    rng = random.Random(9)
    flakes, faces = [], []
    for _ in range(150):
        v = rng.uniform(140, 335)
        limit = next(b[1] + (a[1] - b[1]) * (b[0] - v) / (b[0] - a[0]) for a, b in zip(DOME, DOME[1:]) if v <= b[0])
        a, r = rng.uniform(0, 2 * math.pi), limit * math.sqrt(rng.uniform(0.3, 0.8))
        c = sp.to(CU + math.cos(a) * r, v, math.sin(a) * r)
        i = len(flakes)
        flakes += [c + Vector([rng.uniform(-1, 1) for _ in range(3)]).normalized() * 0.02 for _ in range(4)]
        faces += [(i, i + 1, i + 2), (i, i + 2, i + 3), (i, i + 3, i + 1), (i + 1, i + 3, i + 2)]
    solid.append(paint(mesh_object("glitter", flakes, faces), glitter))

    core = paint(loft(sp, CU, [(135, 12), (170, 20), (215, 44), (250, 66), (300, 66), (346, 58)], 1.0), glow)
    ribs = []
    rows = catmull(DOME, 2)
    for k in range(FLUTES):
        a = 2 * math.pi * k / FLUTES
        ribs.append(tube(sp, [(CU + math.cos(a) * r * 0.965, v, math.sin(a) * r * 0.965, 1.5) for v, r in rows], 6, steps=1))
    ribs.append(tube(sp, [(CU + math.cos(a) * 134, 234, math.sin(a) * 134, 1.6) for a in (2 * math.pi * k / 48 for k in range(49))], 6, steps=1, round_ends=False))
    flower = [petal(sp, 2 * math.pi * k / 5 + math.pi / 2) for k in range(5)] + [ellipsoid(sp, CU, 80, 0, 15, 20, 15, sub=3)]
    objects = [join(solid, "body"), core, paint(dome(sp), clear), paint(join(ribs, "edges"), edge), paint(join(flower, "flower"), rose)]
    modifier(objects[0], "DECIMATE", ratio=0.5)
    modifier(objects[1], "DECIMATE", ratio=0.4)
    modifier(objects[2], "DECIMATE", ratio=0.6)
    for ob in objects:
        ob.data.calc_loop_triangles()
    export(objects, "lightstick")
    preview("lightstick", 0, 8.3, (0, 25, 90, 180), dark=True)
    print("DONE lightstick", sum(len(o.data.loop_triangles) for o in objects), "triangles")


build()
