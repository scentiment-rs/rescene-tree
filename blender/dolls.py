"""remini 인형. 실행: blender --background --python blender/dolls.py -- jota

부위별 치수는 assets/cutouts/doll-*.png의 픽셀을 재서 적었다. 앞면에는 실제 사진을 입히고
사진이 없는 옆과 뒤는 같은 색의 천으로 잇는다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from mathutils.bvhtree import BVHTree  # noqa: E402
from mathutils.kdtree import KDTree  # noqa: E402


def mirror(points, cu):
    return [(2 * cu - p[0], *p[1:]) for p in points]


# 각 함수는 (천 부위, 단단한 부속)을 돌려준다. 천 부위는 (물체, 색 또는 색 함수, 사진을 입힐지)

def jota(sp):
    fur, black = "#3a3733", "#111111"
    parts = [
        (loft(sp, 158, [(37, 8), (45, 50), (60, 78), (80, 98), (100, 109), (125, 114), (150, 112), (175, 102), (192, 88), (207, 68), (220, 42), (229, 10)]), fur, True),
        (loft(sp, 158, [(212, 44), (235, 53), (262, 57), (290, 54), (310, 38), (321, 10)], 0.9), fur, True),
        (tube(sp, [(120, 239, 0, 20), (85, 241, 4, 21), (55, 243, 6, 20)]), fur, True),
        (tube(sp, [(200, 240, 0, 20), (230, 243, 4, 21), (256, 246, 6, 20)]), fur, True),
        (tube(sp, [(130, 300, 0, 25), (128, 340, 2, 24), (130, 369, 6, 22)]), fur, True),
        (tube(sp, [(184, 300, 0, 25), (185, 340, 2, 24), (184, 369, 6, 22)]), fur, True),
        (prism(sp, [(50, 24), (62, 20), (85, 28), (118, 44), (98, 66), (62, 92), (50, 75)], 0, 20), fur, True),
        (prism(sp, [(269, 22), (255, 19), (235, 27), (200, 44), (220, 66), (258, 92), (276, 75)], 0, 20), fur, True),
        (tube(sp, [(158, 296, -44, 12), (140, 304, -72, 11), (112, 292, -78, 10), (88, 292, -66, 10)]), fur, False),
    ]
    silver = plain("silver", "#c9ced2", 0.28, 0.55)
    dark = plain("symbol", "#4a4d55", 0.5)
    green = plain("clover", "#37a94f", 0.9, emit=0.12)
    ink = plain("ink", black, 0.8)
    hard = []
    for u, out in ((29, -1), (287, 1)):
        hard.append(paint(ellipsoid(sp, u, 121, -4, 22, 44, 44, sub=3), silver))
        for dv, dw in ((-13, 0), (13, 0), (0, -13), (0, 13), (0, 0)):
            hard.append(paint(ellipsoid(sp, u + out * 20, 121 + dv, -4 + dw, 4, 10, 10, sub=2), dark))
    arc = [(158 + 126 * math.cos(math.radians(a)), 100 - 90 * math.sin(math.radians(a)), -4, 21) for a in range(172, 7, -12)]
    band = tube(sp, arc, seg=18, steps=3)
    for vert in band.data.vertices:  # 납작하고 폭신한 띠
        vert.co.y = -0.04 + (vert.co.y + 0.04) * 0.85
    middle = sp.to(158, 100, 0)
    for vert in band.data.vertices:
        d = Vector((vert.co.x - middle.x, 0, vert.co.z - middle.z))
        r = math.hypot(d.x / 1.26, d.z / 0.9)
        k = 1 + (1 / r - 1) * 0.5
        vert.co.x, vert.co.z = middle.x + d.x * k, middle.z + d.z * k
    hard.append(paint(band, silver))
    for u, v, turn in ((72, 264, 0), (40, 298, 90), (73, 322, 0), (104, 292, 90)):
        hard.append(paint(ellipsoid(sp, u, v, -52, 20, 25, 7, turn, 3), green))
    hard.append(paint(ellipsoid(sp, 72, 293, -51, 20, 20, 8, sub=3), green))
    hard.append(paint(ellipsoid(sp, 70, 285, -43, 2.6, 4, 2, sub=2), ink))
    hard.append(paint(ellipsoid(sp, 61, 297, -43, 2.6, 4, 2, 70, 2), ink))
    hard.append(paint(tube(sp, [(66, 302, -43, 1.5), (74, 300, -43, 1.5), (77, 290, -43, 1.5)], 6, steps=4), ink))
    return parts, hard, {}


def ribbu(sp):
    white, skin, pink = "#f1f1f0", "#efcabb", "#f28b9b"

    def body(u, v, w):
        return "#ee6f8f" if 233 < v < 242 else white
    parts = [
        (loft(sp, 135, [(12, 8), (18, 46), (32, 78), (52, 100), (78, 116), (108, 126), (140, 128), (165, 123), (188, 111), (206, 92), (222, 66), (236, 20)], 0.84), white, True),
        (loft(sp, 137, [(218, 48), (240, 60), (268, 67), (295, 66), (318, 54), (336, 34), (346, 8)], 0.86), body, True),
        (ellipsoid(sp, 47, 40, -8, 30, 33, 14, -25), pink, True),
        (ellipsoid(sp, 223, 38, -8, 30, 33, 14, 25), pink, True),
        (tube(sp, [(90, 236, 0, 19), (62, 234, 4, 20), (40, 231, 6, 19)]), skin, True),
        (tube(sp, [(188, 238, 0, 19), (218, 234, 4, 20), (242, 229, 6, 19)]), skin, True),
        (tube(sp, [(107, 315, 0, 24), (106, 335, 3, 25), (106, 345, 6, 23)]), skin, True),
        (tube(sp, [(172, 315, 0, 24), (173, 335, 3, 25), (174, 346, 6, 23)]), skin, True),
        (ellipsoid(sp, 137, 308, -62, 27, 32, 24), white, False),
    ]
    gold = plain("gold", "#e3b54a", 0.3, 0.8)
    hard = [paint(ellipsoid(sp, 142, 239, 58, 8, 6, 4, 30, 3), gold)]

    def shaggy(u, v, w, front):
        in_face = front and ((u - 137) / 74) ** 2 + ((v - 156) / 52) ** 2 < 1
        in_seed = front and abs(u - 204) < 24 and 74 < v < 126
        is_ear = v < 74 and (u < 46 + (74 - v) * 0.5 or u > 224 - (74 - v) * 0.5) and math.hypot(min(abs(u - 47), abs(u - 223)), v - 39) < 36
        arm = 205 < v < 262 and abs(u - 137) > 62
        return not (in_face or in_seed or is_ear or arm or v > 318)
    return parts, hard, {"fur": (white, shaggy)}


def ming(sp):
    blue, white = "#cfe2ee", "#f4f1ec"
    parts = [
        (loft(sp, 115, [(4, 10), (12, 45), (26, 69), (50, 88), (75, 95), (100, 99), (125, 102), (150, 108), (175, 111), (196, 106), (211, 88), (222, 62), (229, 18)], 0.84), blue, True),
        (loft(sp, 117, [(214, 48), (240, 57), (270, 54), (298, 42), (320, 26), (330, 8)], 0.85), blue, True),
        (ellipsoid(sp, 101, 177, 86, 20, 20, 17), white, True),
        (ellipsoid(sp, 138, 177, 86, 20, 20, 17), white, True),
        (ellipsoid(sp, 84, 270, 30, 31, 50, 30, 8), blue, True),
        (ellipsoid(sp, 150, 270, 30, 31, 50, 30, -8), blue, True),
        (ellipsoid(sp, 99, 341, 4, 18, 25, 18), blue, True),
        (ellipsoid(sp, 135, 341, 4, 18, 25, 18), blue, True),
    ]
    return parts, [paint(ellipsoid(sp, 118.5, 163, 97, 7, 4.5, 5, sub=3), plain("nose", "#111111", 0.5))], {}


def yam(sp):
    yellow = "#f4d683"
    head = [(91, 8), (98, 36), (110, 65), (125, 83), (145, 98), (170, 108), (190, 112), (210, 109), (230, 98), (249, 78), (264, 48), (273, 12)]

    def hat(u, v, w):
        return "#ff9a48"
    parts = [
        (loft(sp, 193, head, 0.86), yellow, True),
        (loft(sp, 195, [(255, 42), (282, 52), (308, 56), (333, 54), (355, 45), (372, 28), (381, 8)], 0.95), yellow, True),
        (ellipsoid(sp, 57, 181, -20, 53, 73, 13, 6), yellow, True),
        (ellipsoid(sp, 336, 186, -20, 54, 74, 13, -6), yellow, True),
        (ellipsoid(sp, 195, 222, 92, 34, 34, 34), yellow, True),
        (tube(sp, [(150, 288, 0, 20), (115, 293, 4, 22), (89, 297, 6, 20)]), yellow, True),
        (tube(sp, [(240, 288, 0, 20), (272, 292, 4, 22), (297, 295, 6, 20)]), yellow, True),
        (tube(sp, [(173, 350, 0, 23), (174, 380, 3, 21), (175, 399, 7, 19)]), yellow, True),
        (tube(sp, [(218, 350, 0, 23), (218, 380, 3, 21), (217, 399, 7, 19)]), yellow, True),
        (tube(sp, [(193, 352, -46, 6), (193, 352, -74, 6), (193, 330, -84, 6), (193, 316, -100, 6)]), yellow, False),
        (loft(sp, 192, [(27, 10), (32, 14), (45, 19), (65, 27), (85, 34), (99, 37), (103, 30)], 1.0), hat, True),
        (ellipsoid(sp, 192, 17, 0, 15, 15, 15), "#ff5a31", True),
    ]
    orange = plain("glasses", "#ff6a3d", 0.45, emit=0.15)
    rows = catmull(head, 5)

    def surface(u, v):
        r = min(rows, key=lambda q: abs(q[0] - v))[1]
        return 0.86 * math.sqrt(max(0, r * r - (u - 193) ** 2))
    hard = []
    for cu, ru, rv in ((144, 36, 42), (248, 36, 42)):
        ring = [(cu + ru * math.cos(a), 179 + rv * math.sin(a)) for a in (2 * math.pi * k / 28 for k in range(29))]
        hard.append(paint(tube(sp, [(u, v, surface(u, v) + 1.5, 2.9) for u, v in ring], 8, steps=2, round_ends=False), orange))
    hard.append(paint(tube(sp, [(u, 171, surface(u, 171) + 2, 2.9) for u in (179, 189, 201, 212)], 8, steps=3), orange))
    return parts, hard, {}


def zzeroming(sp):
    pink, white = "#f3b3d2", "#f5f1f1"

    def head(u, v, w):
        return white if v > 139 + 9 * smoothstep(-60, 60, w) else pink

    def paw(limit, axis):
        return lambda u, v, w: white if (u if axis == "u" else -v) < limit else pink

    def tail(u, v, w):
        return white if abs(u - 131) < 24 and w < -70 else pink
    curl = tube(sp, [(131, 312, -40, 22), (131, 296, -72, 27), (131, 245, -98, 32), (131, 190, -114, 37), (131, 146, -146, 38), (131, 138, -192, 36), (131, 172, -220, 32), (131, 200, -196, 28)])
    for vert in curl.data.vertices:  # 뒤에서 보면 넓적하고, 옆에서 보면 끝이 말린 꼬리
        vert.co.x *= 1.75
    parts = [
        (loft(sp, 132, [(24, 8), (31, 46), (45, 70), (60, 83), (80, 91), (100, 96), (125, 103), (145, 110), (165, 114), (185, 112), (202, 104), (214, 88), (224, 62), (231, 18)], 0.82), head, True),
        (loft(sp, 131, [(216, 44), (240, 54), (268, 57), (295, 55), (316, 42), (331, 12)], 0.9), pink, True),
        (ellipsoid(sp, 62, 39, -6, 31, 32, 15, -20), pink, True),
        (ellipsoid(sp, 204, 37, -6, 31, 32, 15, 20), pink, True),
        (ellipsoid(sp, 136, 52, 44, 48, 19, 36), pink, True),
        (tube(sp, [(90, 243, 0, 20), (55, 254, 4, 22), (28, 266, 6, 22)]), paw(33, "u"), True),
        (tube(sp, [(172, 243, 0, 20), (202, 248, 4, 21), (224, 256, 4, 19)]), pink, True),
        (tube(sp, [(103, 305, 0, 25), (102, 335, 3, 25), (103, 351, 7, 22)]), paw(-359, "v"), True),
        (tube(sp, [(163, 305, 0, 25), (165, 335, 3, 24), (166, 351, 7, 22)]), paw(-359, "v"), True),
        (curl, tail, False),
    ]
    acorn = (ellipsoid(sp, 122, 24, 58, 23, 19, 21), "#e9a964", True)
    drum = [(ellipsoid(sp, 257, 254, 26, 29, 26, 8), "#e2a072", True), (tube(sp, [(236, 268, 24, 7), (214, 270, 24, 8)]), white, True)]
    return parts, [], {"pieces": [[acorn], drum]}


DOLLS = {"jota": (jota, 158, 398), "ribbu": (ribbu, 135, 375), "ming": (ming, 116, 370), "yam": (yam, 193, 426), "zzeroming": (zzeroming, 131, 381)}


def fuse(sp, parts, triangles):
    """부위를 한 덩어리로 합쳐 봉제선 느낌의 부드러운 골만 남긴 뒤, 부위의 색과 사진 여부를 되살린다."""
    points, owner = [], []
    for i, (ob, _, _) in enumerate(parts):
        for v in ob.data.vertices:
            points.append(v.co.copy())
            owner.append(i)
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    looks = [(c, photo) for _, c, photo in parts]
    ob = join([p[0] for p in parts], "fur")
    modifier(ob, "REMESH", mode="VOXEL", voxel_size=0.028, use_smooth_shade=True)
    modifier(ob, "SMOOTH", factor=0.5, iterations=5)
    count = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    modifier(ob, "DECIMATE", ratio=min(1, triangles / count))
    smooth(ob)

    me = ob.data
    base = me.color_attributes.new("base", "FLOAT_COLOR", "POINT")
    for v in me.vertices:
        color, photo = looks[owner[tree.find(v.co)[1]]]
        u, vv, w = sp.back(v.co)
        rgb = linear(color(u, vv, w) if callable(color) else color)
        base.data[v.index].color = (*rgb, smoothstep(0.12, 0.5, -v.normal.y) if photo else 0.0)
    return ob


def bake(ob, sp, front, name, size=1024):
    me = ob.data
    select_only(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")
    atlas = me.uv_layers.active
    atlas.name = "atlas"
    projected = me.uv_layers.new(name="front")
    w, h = front.size
    for loop in me.loops:
        u, v, _ = sp.back(me.vertices[loop.vertex_index].co)
        projected.data[loop.index].uv = (u / w, 1 - v / h)
    me.uv_layers["atlas"].active = True
    me.uv_layers["atlas"].active_render = True

    mat = bpy.data.materials.new("fabric")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    new = nodes.new
    out, emit = new("ShaderNodeOutputMaterial"), new("ShaderNodeEmission")
    uv, photo = new("ShaderNodeUVMap"), new("ShaderNodeTexImage")
    uv.uv_map = "front"
    photo.image, photo.extension = front, "EXTEND"
    attr = new("ShaderNodeVertexColor")
    attr.layer_name = "base"
    noise, ramp = new("ShaderNodeTexNoise"), new("ShaderNodeMapRange")
    noise.inputs["Scale"].default_value = 34
    noise.inputs["Detail"].default_value = 6
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.3, 0.7
    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.95, 1.03
    fabric, mix = new("ShaderNodeVectorMath"), new("ShaderNodeMix")
    fabric.operation = "SCALE"
    mix.data_type = "RGBA"
    colors = [s for s in mix.inputs if s.type == "RGBA"]
    links.new(uv.outputs[0], photo.inputs[0])
    links.new(noise.outputs[0], ramp.inputs["Value"])
    links.new(attr.outputs["Color"], fabric.inputs[0])
    links.new(ramp.outputs[0], next(s for s in fabric.inputs if s.name == "Scale"))
    links.new(attr.outputs["Alpha"], mix.inputs[0])
    links.new(fabric.outputs[0], colors[0])
    links.new(photo.outputs["Color"], colors[1])
    links.new(next(s for s in mix.outputs if s.type == "RGBA"), emit.inputs[0])
    links.new(emit.outputs[0], out.inputs[0])
    target = new("ShaderNodeTexImage")
    target.image = bpy.data.images.new(name, size, size)
    nodes.active = target
    me.materials.clear()
    me.materials.append(mat)
    scene = bpy.context.scene
    scene.cycles.samples = 4
    scene.render.bake.margin = 10
    bpy.ops.object.bake(type="EMIT")
    target.image.filepath_raw = str(BUILD / f"{name}.png")
    target.image.file_format = "PNG"
    target.image.save()

    # 웹용 재질: 사진에 담긴 조명을 살리려고 같은 그림을 은은하게 스스로 빛나게도 쓴다
    nodes.clear()
    out, shader, image = new("ShaderNodeOutputMaterial"), new("ShaderNodeBsdfPrincipled"), new("ShaderNodeTexImage")
    image.image = target_image = bpy.data.images[name]
    links.new(image.outputs[0], shader.inputs["Base Color"])
    links.new(image.outputs[0], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 0.4
    shader.inputs["Roughness"].default_value = 0.95
    links.new(shader.outputs[0], out.inputs[0])
    me.uv_layers.remove(me.uv_layers["front"])
    me.color_attributes.remove(me.color_attributes["base"])
    return target_image


def tufts(ob, sp, allowed, count):
    """복슬복슬한 털. 가닥마다 뿌리의 천 색을 그대로 쓴다."""
    rng = random.Random(5)
    me = ob.data
    me.calc_loop_triangles()
    uv = me.uv_layers["atlas"].data
    tris = list(me.loop_triangles)
    picked = rng.choices(tris, weights=[t.area for t in tris], k=count * 2)
    verts, uvs, normals = [], [], []
    for t in picked:
        if len(verts) >= count * 3:
            break
        a, b = sorted((rng.random(), rng.random()))
        k = (a, b - a, 1 - b)
        p = sum((me.vertices[i].co * f for i, f in zip(t.vertices, k)), Vector())
        n = sum((me.vertices[i].normal * f for i, f in zip(t.vertices, k)), Vector()).normalized()
        u, v, w = sp.back(p)
        if not allowed(u, v, w, n.y < -0.2):
            continue
        down = Vector((rng.uniform(-0.5, 0.5), rng.uniform(-0.3, 0.3), -1))
        flow = (down - n * down.dot(n)).normalized()
        side = n.cross(flow) * rng.uniform(0.012, 0.022)
        tip = p + (flow * 0.8 + n * rng.uniform(0.35, 0.75)) * rng.uniform(0.09, 0.17)
        left, right = p - side, p + side
        if (right - left).cross(tip - left).dot(n) < 0:  # 앞면이 늘 바깥을 보게 한다
            left, right = right, left
        verts += [left, right, tip]
        root = sum((Vector(uv[i].uv) * f for i, f in zip(t.loops, k)), Vector((0, 0)))
        uvs += [root] * 3
        normals += [n] * 3
    fur = bpy.data.meshes.new("tufts")
    fur.from_pydata([tuple(v) for v in verts], [], [(i, i + 1, i + 2) for i in range(0, len(verts), 3)])
    layer = fur.uv_layers.new(name="atlas")
    for loop in fur.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    smooth_ob = bpy.data.objects.new("tufts", fur)
    bpy.context.collection.objects.link(smooth_ob)
    for p in fur.polygons:
        p.use_smooth = True
    fur.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
    fur.materials.append(ob.data.materials[0])
    return smooth_ob


def build(key):
    reset()
    make, cu, height = DOLLS[key]
    sp = Space(cu, height / 2)
    name = f"doll-{key}"
    front = bpy.data.images.load(str(BUILD / f"{name}-front.png"))
    parts, hard, extra = make(sp)
    fabric = [fuse(sp, parts, 6500)] + [fuse(sp, p, 900) for p in extra.get("pieces", [])]
    body = join(fabric, "fur")
    bake(body, sp, front, name)
    objects = [body]
    if "fur" in extra:
        objects.append(tufts(body, sp, extra["fur"][1], 5200))
    objects += [join(hard, "parts")] if hard else []
    export(objects, name)
    preview(name, 0, height * SCALE * 1.12)
    print("DONE", name, sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons), "triangles")


build(sys.argv[sys.argv.index("--") + 1])
