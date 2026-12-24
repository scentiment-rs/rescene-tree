"""뱃지, 네임택, 키링, 로켓, 와펜, 코스터.
실행: blender --background --python blender/goods.py -- keyring-a coaster ...   (먼저 python blender/goods_textures.py)

좌표는 오려낸 사진의 픽셀이고, 립밤 키링만 원본 이미지의 픽셀이다. 원점의 좌우는 끈이 걸리는 자리에 맞춘다.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
import numpy as np  # noqa: E402
from mathutils.geometry import delaunay_2d_cdt  # noqa: E402


def silver():
    return bpy.data.materials.get("silver") or plain("silver", "#d3d6db", 0.24, 0.65, emit=0.06)


def load(name):
    return bpy.data.images.load(str(BUILD / f"{name}.png"))


def textured(name, color, roughness=0.6, metallic=0.0, emit=None, detail=None, cut=False):
    """사진을 입힌 재질. detail이 있으면 요철과 금속 그림도 함께 쓴다."""
    m = plain(name, "#ffffff", roughness, metallic)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")

    def image(kind, data=False):
        t = nodes.new("ShaderNodeTexImage")
        t.image = load(kind)
        if data:
            t.image.colorspace_settings.name = "Non-Color"
        return t
    t = image(color)
    # 밤 조명에 색이 물들지 않게, 받는 빛은 줄이고 사진 색을 스스로 내게 한다
    mix = nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    one, two = [s for s in mix.inputs if s.type == "RGBA"]
    lit = 0.75 if detail else 0.42
    two.default_value = (lit, lit, lit, 1)
    links.new(t.outputs["Color"], one)
    links.new(next(s for s in mix.outputs if s.type == "RGBA"), b.inputs["Base Color"])
    links.new(t.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = emit or (0.3 if detail else 0.58)
    if cut:
        r = nodes.new("ShaderNodeMath")
        r.operation = "ROUND"
        links.new(t.outputs["Alpha"], r.inputs[0])
        links.new(r.outputs[0], b.inputs["Alpha"])
    if detail:
        n, s = nodes.new("ShaderNodeNormalMap"), nodes.new("ShaderNodeSeparateColor")
        links.new(image(f"{detail}-normal", True).outputs["Color"], n.inputs["Color"])
        links.new(n.outputs[0], b.inputs["Normal"])
        links.new(image(f"{detail}-orm", True).outputs["Color"], s.inputs[0])
        links.new(s.outputs[1], b.inputs["Roughness"])
        links.new(s.outputs[2], b.inputs["Metallic"])
    return m


def clear(name, color, alpha, emit=0.15, roughness=0.06):
    m = plain(name, color, roughness, 0.0, emit)
    next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Alpha"].default_value = alpha
    m.surface_render_method = "BLENDED"
    return m


def set_uv(ob, fn):
    layer = ob.data.uv_layers.get("UVMap") or ob.data.uv_layers.new(name="UVMap")
    for loop in ob.data.loops:
        layer.data[loop.index].uv = fn(loop.vertex_index)
    return ob


def photo_uv(ob, sp, w, h):
    def at(i):
        u, v, _ = sp.back(ob.data.vertices[i].co)
        return u / w, 1 - v / h
    return set_uv(ob, at)


def raw(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


class Cut:
    """goods_textures.py가 뽑아 둔 윤곽과 높이"""

    def __init__(self, name):
        info = json.loads((BUILD / f"{name}-shape.json").read_text())
        maps = np.load(BUILD / f"{name}-shape.npz")
        self.loops, self.inset, self.step = info["loops"], info["inset"], info["step"]
        self.mask, self.front, self.back, self.distance = (maps[k] for k in ("mask", "front", "back", "distance"))
        self.h, self.w = self.mask.shape

    def at(self, grid, u, v):
        return float(grid[min(self.h - 1, max(0, round(v))), min(self.w - 1, max(0, round(u)))])

    def triangles(self, spacing):
        points = [p for q in self.loops for p in q]
        edges, i = [], 0
        for q in self.loops:
            edges += [(i + k, i + (k + 1) % len(q)) for k in range(len(q))]
            i += len(q)
        if spacing:
            points = points + self.inset
            for r, v in enumerate(np.arange(spacing / 2, self.h, spacing * 0.866)):
                points += [(u, v) for u in np.arange(spacing / 2 * (1 + r % 2), self.w, spacing)
                           if self.at(self.distance, u, v) > self.step * 1.3]
        verts, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in points], edges, [], 0, 1e-4)
        keep = []
        for f in faces:
            u, v = (sum(verts[k][a] for k in f) / len(f) for a in (0, 1))
            # 얇은 테두리에서는 마스크 한 픽셀 차이로 구멍이 나지 않게 다각형으로 판정한다
            if self.inside(u, v):
                keep.append(tuple(f))
        return [tuple(v) for v in verts], keep

    def inside(self, u, v):
        odd = False
        for q in self.loops:
            for (x1, y1), (x2, y2) in zip(q, q[1:] + q[:1]):
                if (y1 > v) != (y2 > v) and u < (x2 - x1) * (v - y1) / (y2 - y1) + x1:
                    odd = not odd
        return odd


def plate(sp, name, front_mat, side_mat, spacing=16, back_spacing=0, du=0, dv=0, lift=0):
    """사진 윤곽대로 깎은 판. 앞면은 높이 그림을 따라 볼록하고, 옆면과 뒷면은 다른 재질이다."""
    cut = Cut(name)
    parts = []
    for grid, space, mat, toward in ((cut.front, spacing, front_mat, 1), (cut.back, back_spacing, side_mat, -1)):
        pts, faces = cut.triangles(space)
        ob = raw("face", [sp.to(u + du, v + dv, cut.at(grid, u, v) + lift) for u, v in pts], faces)
        ob.data.update()
        flip = sum(p.normal.y * p.area for p in ob.data.polygons) * toward > 0
        if flip:
            ob.data.flip_normals()
        photo_uv(ob, sp, cut.w, cut.h)
        parts.append(paint(ob, mat))
    verts, faces = [], []
    for q in cut.loops:
        i, n = len(verts), len(q)
        verts += [sp.to(u + du, v + dv, cut.at(g, u, v) + lift) for g in (cut.front, cut.back) for u, v in q]
        faces += [(i + k, i + (k + 1) % n, i + n + (k + 1) % n, i + n + k) for k in range(n)]
    parts.append(paint(mesh_object("side", verts, faces), side_mat))
    return parts


def ring(sp, u, v, w, r, thick, rv=None, tilt=0.0, seg=28, sides=8):
    """tilt는 세로축으로 돌린 각도"""
    c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    path = [(u + math.cos(a) * r * c, v + math.sin(a) * (rv or r), w + math.cos(a) * r * s, thick)
            for a in (2 * math.pi * k / seg for k in range(seg + 1))]
    return tube(sp, path, sides, steps=1, round_ends=False)


def between(points, gap):
    """꺾은선을 따라 gap 간격의 자리와 방향"""
    out, carry = [], 0.0
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        length = (b - a).length
        t = carry
        while t <= length:
            out.append((a.lerp(b, t / length), (b - a).normalized()))
            t += gap
        carry = t - length
    return out


def chain(sp, points, size, thick, seg=7, sides=3):
    """고리를 번갈아 돌려 이은 사슬"""
    links = []
    for i, (p, d) in enumerate(between(points, size * 1.45)):
        across = d.cross(Vector((0, 0, 1))).normalized()
        if i % 2:
            across = d.cross(across)
        path = [p + d * math.cos(a) * size + across * math.sin(a) * size * 0.62 for a in (2 * math.pi * k / seg for k in range(seg + 1))]
        links.append(tube(sp, [(*q, thick) for q in path], sides, steps=1, round_ends=False))
    return paint(join(links, "chain"), silver())


def beads(sp, points, r):
    return paint(join([ellipsoid(sp, *p, r, r, r, sub=1) for p, _ in between(points, r * 2.25)], "beads"), silver())


def ribbon(sp, rows, across=6, steps=6):
    """rows는 (u, v, w, 반너비, 폭 방향 각도, 골의 깊이). 천 한 겹이라 양면이 보인다."""
    rows = catmull(rows, steps)
    verts, uv = [], []
    for i, (u, v, w, half, angle, fold) in enumerate(rows):
        c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        for j in range(across + 1):
            t = j / across * 2 - 1
            verts.append(sp.to(u + c * t * half, v + s * t * half, w + math.cos(t * math.pi * 1.5) * fold))
            uv.append((j / across, i * 0.2))
    n = across + 1
    ob = raw("ribbon", verts, [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)
                               for i in range(len(rows) - 1) for j in range(across)])
    return set_uv(ob, lambda i: uv[i])


def star(sp, u, v, w, r):
    verts = [sp.to(u, v, w + 6), sp.to(u, v, w - 6)]
    for k in range(16):
        a = math.pi * k / 8 + 0.12
        q = r * (0.3 if k % 2 else 1.0 if k % 4 == 0 else 0.76)
        verts.append(sp.to(u + math.cos(a) * q, v + math.sin(a) * q, w))
    faces = [(c, 2 + k, 2 + (k + 1) % 16) for c in (0, 1) for k in range(16)]
    ob = mesh_object("star", verts, faces)
    paint(ob, silver())
    for p in ob.data.polygons:
        p.use_smooth = False
    return [ob, paint(ellipsoid(sp, u, v, w + 4, r * 0.17, r * 0.17, 3.5, sub=2), plain("gem", "#23527f", 0.1, 0.2))]


HEART = [((16 * math.sin(t) ** 3) / 16, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 2.5) / 14.5)
         for t in (2 * math.pi * k / 44 for k in range(44))]


def heart(sp, center, x, y, z, half, profile, top=None):
    """x, y, z는 하트의 오른쪽, 위, 앞 방향. profile은 (크기 비율, 앞뒤 위치)"""
    c = Vector(center)
    rings = [[sp.to(*(c + x * hx * half * s + y * hy * half * s + z * d)) for hx, hy in HEART] for s, d in profile]
    return rings_to_mesh("heart", rings)


# ── 굿즈 ──

def badge(name):
    cut = Cut(name)
    sp = Space(cut.w / 2, cut.h / 2)
    parts = plate(sp, name, textured("enamel", f"{name}-color", detail=name), silver(), 26)
    for v in (cut.h * 0.45, cut.h * 0.75):  # 뒷면의 핀 마개 두 개
        for r, w0, w1 in ((17, -13, -7), (10, -20, -13)):
            disc = [(cut.w / 2 + math.cos(a) * r, v + math.sin(a) * r) for a in (2 * math.pi * k / 16 for k in range(16))]
            parts.append(paint(prism(sp, disc, w0, w1), silver()))
    return parts, sp, cut.w, cut.h


def nametag(name):
    cut = Cut(name)
    sp = Space(cut.w / 2, cut.h / 2)
    parts = plate(sp, name, textured("print", f"{name}-color", 0.35), plain("acrylic", "#eef4fb", 0.2, emit=0.15), 0)
    u, v = cut.w / 2, cut.h / 2
    steel = silver()
    parts.append(paint(prism(sp, [(u - 16, v - 30), (u + 16, v - 30), (u + 16, v + 22), (u - 16, v + 22)], -15, -6), clear("pad", "#ffffff", 0.45)))
    parts.append(paint(tube(sp, [(u, v - 40, -30, 11), (u, v - 15, -25, 12), (u, v + 14, -19, 10)], 10, 0.5, steps=3), steel))
    parts.append(paint(tube(sp, [(u - 52, v - 12, -27, 2.4), (u, v - 9, -33, 2.4), (u + 52, v - 12, -27, 2.4)], 6, steps=4), steel))
    parts.append(paint(tube(sp, [(u - 52, v - 12, -27, 2), (u - 56, v - 2, -27, 2), (u, v + 3, -31, 2), (u + 48, v - 6, -27, 2)], 6, steps=4), steel))
    parts.append(paint(ring(sp, u + 54, v - 10, -27, 5, 2, seg=12, sides=5), steel))
    return parts, sp, cut.w, cut.h


def locket(name):
    cut = Cut(name)
    sp = Space(181, cut.h / 2)
    dark = plain("oxidized", "#8f9094", 0.4, 0.6, emit=0.1)
    return plate(sp, name, textured("relief", "locket-color", detail=name, emit=0.4), dark, 9, 18), sp, cut.w, cut.h


def wappen(name):
    cut = Cut(name)
    hole = min(cut.loops, key=len)
    u, v = (sum(p[a] for p in hole) / len(hole) for a in (0, 1))
    sp = Space(u, cut.h / 2)
    felt = plain("felt", "#7d7977", 0.95, emit=0.12)
    parts = plate(sp, name, textured("embroidery", "wappen-color", detail=name), felt, 10)
    if len(hole) < 40:
        parts.append(paint(ring(sp, u, v, 7, 11, 3, seg=20), silver()))
        parts.append(paint(ring(sp, u, v, -6, 11, 3, seg=20), silver()))
    return parts, sp, cut.w, cut.h


def coaster(name):
    size = 732
    sp = Space(size / 2, size / 2)
    c = size / 2
    glass, edge = clear("acrylic", "#eaf4ff", 0.1, 0.05), clear("edge", "#ffffff", 0.5, 0.25)
    disc = [[sp.to(c + math.cos(a) * r, c + math.sin(a) * r, w) for a in (2 * math.pi * k / 72 for k in range(72))]
            for r, w in ((354, -17), (362, -11), (362, 11), (354, 17))]
    parts = [paint(rings_to_mesh("disc", disc), glass)]
    for w in (-14, 14):
        parts.append(paint(ring(sp, c, c, w, 358, 3.2, seg=72, sides=5), edge))
    art = raw("art", [sp.to(c + math.cos(a) * 340, c + math.sin(a) * 340, 0) for a in (-2 * math.pi * k / 48 for k in range(48))], [tuple(range(48))])
    parts.append(paint(photo_uv(art, sp, size, size), textured("mosaic", "coaster-color", 0.45, cut=True)))
    return parts, sp, size, size


def clasp(sp, u, v, r):
    """회전 고리: 짧은 목과 그 아래 작은 고리"""
    s = silver()
    return [paint(tube(sp, [(u, v - r * 1.1, 0, r * 0.55), (u, v, 0, r * 0.75), (u, v + r * 0.6, 0, r * 0.5)], 12, steps=2), s)]


def tag(sp, corners, w, thick, w_px, h_px, mat, rim=2.5):
    """사진이 앞면에 그대로 비치는 금속 판"""
    n = len(corners)
    cu, cv = (sum(p[a] for p in corners) / n for a in (0, 1))
    grow = lambda d: [(p[0] + (p[0] - cu) / max(1, math.hypot(p[0] - cu, p[1] - cv)) * d, p[1] + (p[1] - cv) / max(1, math.hypot(p[0] - cu, p[1] - cv)) * d) for p in corners]
    body = paint(prism(sp, grow(rim), w - thick / 2, w + thick / 2), silver())
    for p in body.data.polygons:
        p.use_smooth = False
    face = raw("tag", [sp.to(u, v, w + thick / 2 + 0.6) for u, v in corners], [tuple(range(n))])
    face.data.update()
    if face.data.polygons[0].normal.y > 0:
        face.data.flip_normals()
    return [body, paint(photo_uv(face, sp, w_px, h_px), mat)]


def keyring_a(name):
    W, H = 389, 595
    sp = Space(82, H / 2)
    s = silver()
    photo = textured("photo", "keyring-a-color", 0.35, 0.1)
    stripes = textured("stripes", "ribbon-color", 0.9)
    parts = [paint(ring(sp, 82, 62, 0, 49, 7, seg=40, sides=12), s), paint(ring(sp, 82, 156, 0, 20, 3, tilt=20), s),
             paint(ring(sp, 82, 182, 3, 16, 2.4, tilt=-35), s), *clasp(sp, 82, 127, 11)]
    parts.append(chain(sp, [(82, 200, 3), (82, 290, 5)], 6.5, 1.6))
    parts += tag(sp, [(35, 298), (128, 298), (128, 461), (35, 461)], 6, 10, W, H, photo)
    parts.append(chain(sp, [(70, 185, 5), (40, 205, 8)], 5, 1.4))
    parts += star(sp, 28, 226, 9, 28)
    knot = (134, 180)
    parts.append(paint(ribbon(sp, [(knot[0], knot[1], -2, 15, -25, 5), (148, 235, -8, 22, -22, 6), (168, 330, -16, 27, -18, 5), (186, 430, -10, 31, -16, 6), (203, 505, -16, 31, -38, 4)]), stripes))
    parts.append(paint(ribbon(sp, [(knot[0], knot[1], 2, 15, -35, 5), (178, 245, 8, 27, -33, 7), (240, 345, 0, 32, -31, 6), (305, 450, 10, 35, -32, 7), (362, 545, 2, 34, -62, 4)]), stripes))
    parts.append(paint(ribbon(sp, [(104, 166, -4, 11, 62, 4), (122, 160, 9, 14, 72, 4), (150, 184, 11, 15, 58, 4), (158, 200, -4, 13, 55, 3)]), stripes))
    parts += tag(sp, [(103, 207), (122, 196), (201, 341), (182, 352)], 22, 6, W, H, photo, 1.5)
    parts.append(beads(sp, [(120, 190, 18), (165, 250, 28), (222, 335, 24), (268, 398, 26)], 4.2))
    parts.append(beads(sp, [(194, 350, 22), (215, 400, 18), (236, 450, 20), (246, 500, 18)], 4.2))
    return parts, sp, W, H


def keyring_b(name):
    W, H = 406, 618
    sp = Space(185, H / 2)
    s = silver()
    lace = textured("lace", "keyring-b-color", 0.9, cut=True)
    photo = textured("photo", "keyring-b-color", 0.35, 0.1)
    hook = [(185, 78), (163, 60), (146, 36), (146, 16), (160, 7), (176, 12), (185, 26), (194, 12), (210, 7), (224, 16), (224, 36), (207, 60), (187, 78)]
    parts = [paint(tube(sp, [(u, v, 0, 5) for u, v in hook], 10, steps=3), s), *clasp(sp, 185, 92, 11),
             paint(ring(sp, 185, 122, 8, 15, 2.6, tilt=25), s), paint(ring(sp, 185, 168, 8, 12, 2.2, tilt=-30), s)]

    def strip(rows):
        return paint(photo_uv(ribbon(sp, rows), sp, W, H), lace)
    parts.append(strip([(24, 103, 4, 32, 97, 3), (80, 117, 14, 31, 97, 4), (135, 131, 14, 25, 98, 5), (170, 140, 4, 22, 95, 3)]))
    parts.append(strip([(346, 101, 4, 32, 83, 3), (290, 116, 14, 31, 80, 4), (235, 133, 14, 27, 78, 5), (200, 142, 4, 22, 85, 3)]))
    parts.append(strip([(172, 150, -2, 24, 45, 3), (120, 178, -10, 30, 50, 4), (68, 225, -14, 33, 35, 5), (32, 300, -4, 33, 8, 5), (40, 355, 6, 33, -30, 4), (92, 400, 10, 34, -78, 3)]))
    parts.append(strip([(198, 150, -2, 24, -45, 3), (240, 205, -12, 31, -38, 4), (290, 275, -6, 33, -32, 5), (340, 360, -14, 34, -26, 5), (385, 455, -4, 34, -22, 4)]))
    parts.append(paint(ellipsoid(sp, 185, 142, 6, 24, 27, 16, sub=3), plain("knot", "#efecea", 0.95, emit=0.25)))
    parts.append(chain(sp, [(185, 178, 10), (185, 376, 12)], 7.5, 1.8))
    oval = [(185 + math.cos(a) * 38, 450 + math.sin(a) * 69) for a in (2 * math.pi * k / 32 for k in range(32))]
    parts += tag(sp, oval, 12, 10, W, H, photo, 4)
    parts.append(chain(sp, [(175, 176, 12), (138, 288, 16)], 5, 1.3, 6, 3))
    parts += star(sp, 128, 309, 17, 27)
    parts.append(chain(sp, [(196, 176, 12), (232, 355, 14)], 5, 1.3, 6, 3))
    parts += tag(sp, [(224, 359), (244, 355), (257, 411), (237, 415)], 14, 5, W, H, photo, 1)
    parts.append(chain(sp, [(206, 174, 6), (262, 390, 4), (321, 612, 4)], 5, 1.3, 6, 3))
    return parts, sp, W, H


def lipbalm(name):
    box = (270, 105, 913, 960)
    W, H = box[2] - box[0], box[3] - box[1]
    sp = Space(640, (box[1] + box[3]) / 2)
    s = silver()
    glass, edge = clear("acrylic", "#f3f9ff", 0.27, 0.12), clear("edge", "#ffffff", 0.55, 0.25)
    parts = [paint(ring(sp, 640, 205, 0, 87, 12, seg=48, sides=12), s), *clasp(sp, 630, 318, 16), paint(ring(sp, 628, 345, 0, 36, 4.5, tilt=15), s)]
    parts.append(beads(sp, [(598, 352, 4), (530, 425, 12), (450, 470, 10)], 5))
    parts.append(beads(sp, [(604, 362, -6), (545, 440, 0), (450, 472, 4)], 5))
    cr, sr = math.cos(0.35), math.sin(0.35)
    parts.append(paint(heart(sp, (412, 470, 8), Vector((cr, -sr, 0)), Vector((-sr, -cr, 0)), Vector((0, 0, 1)), 35,
                             [(0.3, -13), (0.75, -10), (1, 0), (0.75, 10), (0.3, 13)]), s))
    parts.append(chain(sp, [(618, 380, 4), (600, 480, 14), (570, 565, 20)], 13, 3))

    # 립밤이 투명 하트를 비스듬히 통과한다
    a = Vector((0.72, -0.28, -0.63)).normalized()
    up = Vector((0, -1, 0))
    b = (up - a * up.dot(a)).normalized()
    c = a.cross(b)
    if c.z < 0:
        c = -c
    mid = Vector((512, 792, 20))
    parts.append(paint(tube(sp, [(556, 600, 34, 3.5), (552, 640, 44, 3.5), (572, 648, 20, 3.5), (584, 600, 16, 3.5), (568, 566, 22, 3.5), (556, 600, 34, 3.5)], 8, steps=4, round_ends=False), s))
    hc = mid + b * 28
    parts.append(paint(heart(sp, hc, c, b, -a, 172, [(0.95, -24), (1, -18), (1, 18), (0.95, 24)]), glass))
    for d in (-22, 22):
        rim = [hc + c * hx * 168 + b * hy * 168 - a * d for hx, hy in HEART + HEART[:1]]
        parts.append(paint(tube(sp, [(*p, 3) for p in rim], 5, steps=1, round_ends=False), edge))
    parts.append(paint(ellipsoid(sp, 628, 868, 0, 52, 22, 36, -12, 3), glass))

    def barrel(t0, t1, r, mat, uv=False):
        n, rows = 40, [(t0, r * 0.93), (t0 + 5, r), (t1 - 5, r), (t1, r * 0.93)]
        rings = [[sp.to(*(mid + a * t + c * math.cos(f) * q + b * math.sin(f) * q)) for f in (2 * math.pi * k / n for k in range(n))] for t, q in rows]
        ob = rings_to_mesh("barrel", rings)
        if uv:
            layer = ob.data.uv_layers.new(name="UVMap")
            for p in ob.data.polygons:
                ks = [ob.data.loops[i].vertex_index for i in p.loop_indices]
                wrap = max(k % n for k in ks) - min(k % n for k in ks) > n / 2
                for i, k in zip(p.loop_indices, ks):
                    j = k % n + (n if wrap and k % n < n / 2 else 0)
                    layer.data[i].uv = ((rows[k // n][0] - t0) / (t1 - t0), 0.25 + j / n)
        return paint(ob, mat)
    white = plain("cap", "#f6f5f7", 0.35, emit=0.2)
    parts += [barrel(-235, -92, 70, white), barrel(-92, 178, 66, textured("label", "lipbalm-label", 0.35), True), barrel(178, 212, 69, white)]

    w, h = 118, 58
    turn = lambda x, y: (x * 0.86 - y * 0.5, x * 0.5 + y * 0.86)
    corners = [turn(x, y) for x, y in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    base = hc - a * 25 - c * 78 + b * 70
    logo = raw("logo", [sp.to(*(base + c * x + b * y)) for x, y in corners], [(0, 1, 2, 3)])
    uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
    parts.append(paint(set_uv(logo, lambda i: uv[i]), textured("logo", "lipbalm-logo", 0.5, cut=True)))

    rose = plain("rose", "#f0889f", 0.35, emit=0.32)
    parts += plate(sp, "lipbalm-letters", rose, rose, 0, 0, 577, 370, 14)
    parts.append(paint(ring(sp, 676, 388, 8, 20, 4, tilt=40, seg=18), s))
    return parts, sp, W, H


MAKE = {"badge": badge, "nametag": nametag, "locket": locket, "wappen": wappen, "coaster": coaster,
        "keyring-a": keyring_a, "keyring-b": keyring_b, "lipbalm-keyring": lipbalm}

for name in sys.argv[sys.argv.index("--") + 1:]:
    reset()
    make = MAKE.get(name) or MAKE[name.split("-")[0]]
    parts, sp, w, h = make(name)
    for p in parts:  # 합칠 때 첫 부품에 UV가 없으면 나머지의 사진 좌표까지 사라진다
        if not p.data.uv_layers:
            p.data.uv_layers.new(name="UVMap")
    see_through = [p for p in parts if p.data.materials[0].surface_render_method == "BLENDED"]
    objects = [join([p for p in parts if p not in see_through], name)] + ([join(see_through, "clear")] if see_through else [])
    for o in objects:
        o.data.calc_loop_triangles()
    export(objects, name)
    long = max(w, h) * SCALE * 1.15
    preview(name, 0, long if name not in ("keyring-a", "keyring-b") else long * 1.05, dark=name in ("coaster", "lipbalm-keyring"))
    print("DONE", name, sum(len(o.data.loop_triangles) for o in objects), "triangles")
