"""인형과 응원봉 스크립트가 함께 쓰는 도구. 좌표는 오려낸 사진의 픽셀(u 오른쪽, v 아래, w 앞쪽)이다."""
import math
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "blender/build"
SCALE = 0.01


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.view_settings.view_transform = "Standard"
    return scene


def linear(hex_color):
    c = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Space:
    """사진 픽셀 좌표를 블렌더 좌표로 바꾼다. 앞은 -Y, 위는 +Z."""

    def __init__(self, cu, cv):
        self.cu, self.cv = cu, cv

    def to(self, u, v, w=0.0):
        return Vector(((u - self.cu) * SCALE, -w * SCALE, (self.cv - v) * SCALE))

    def back(self, p):
        return p.x / SCALE + self.cu, self.cv - p.z / SCALE, -p.y / SCALE


def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return ob


def rings_to_mesh(name, rings):
    """같은 점 개수의 고리들을 이어 막힌 입체로 만든다."""
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
             for i in range(len(rings) - 1) for j in range(n)]
    faces += [tuple(range(n)), tuple(range(len(verts) - n, len(verts)))]
    return mesh_object(name, verts, faces)


def catmull(rows, steps):
    """몇 개만 적은 단면 치수를 매끈하게 잇는다."""
    out = []
    for i in range(len(rows) - 1):
        p = [rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]]
        for s in range(steps):
            t = s / steps
            out.append(tuple(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                for a, b, c, d in zip(*p)))
    out.append(tuple(rows[-1]))
    return out


def loft(sp, cu, rows, depth=0.88, w=0.0, seg=56, power=2.0):
    """rows는 (높이 v, 반너비). 사진의 옆 윤곽을 그대로 따른다."""
    rings = []
    for v, r in catmull(rows, 5):
        r = max(r, 0.5)
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            c, s = math.cos(a), math.sin(a)
            e = 2 / power
            ring.append(sp.to(cu + math.copysign(abs(c) ** e, c) * r, v, w + math.copysign(abs(s) ** e, s) * r * depth))
        rings.append(ring)
    return rings_to_mesh("loft", rings)


def ellipsoid(sp, u, v, w, ru, rv, rw, turn=0.0, sub=4):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    m = Matrix.Translation(sp.to(u, v, w)) @ Matrix.Rotation(math.radians(turn), 4, "Y") @ Matrix.Diagonal(
        (ru * SCALE, rw * SCALE, rv * SCALE, 1))
    bm.transform(m)
    me = bpy.data.meshes.new("ellipsoid")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("ellipsoid", me)
    bpy.context.collection.objects.link(ob)
    return ob


def tube(sp, points, seg=20, flat=1.0, steps=8, round_ends=True):
    """points는 (u, v, w, 반지름). flat은 앞뒤 방향 두께 비율."""
    rows = catmull(points, steps)
    if round_ends:
        def cap(end, near):
            a, b = sp.to(*end[:3]), sp.to(*near[:3])
            d = (a - b).normalized()
            out = []
            for k in range(1, 6):
                t = k / 5 * math.pi / 2
                u, v, w = sp.back(a + d * math.sin(t) * end[3] * SCALE)
                out.append((u, v, w, max(0.3, end[3] * math.cos(t))))
            return out
        rows = cap(rows[0], rows[1])[::-1] + rows + cap(rows[-1], rows[-2])
    centers = [sp.to(*r[:3]) for r in rows]
    rings, side = [], None
    for i, c in enumerate(centers):
        t = (centers[min(i + 1, len(centers) - 1)] - centers[max(i - 1, 0)]).normalized()
        if side is None:
            side = t.cross(Vector((0, 1, 0)))
            if side.length < 0.1:
                side = Vector((1, 0, 0))
        side = (side - t * side.dot(t)).normalized()
        up = t.cross(side)
        r = rows[i][3] * SCALE
        rings.append([c + side * math.cos(a) * r + up * math.sin(a) * r * flat
                      for a in (2 * math.pi * k / seg for k in range(seg))])
    return rings_to_mesh("tube", rings)


def prism(sp, poly, w0, w1):
    n = len(poly)
    verts = [sp.to(u, v, w) for w in (w0, w1) for u, v in poly]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh_object("prism", verts, faces)


def select_only(*objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def join(objects, name):
    select_only(*objects)
    if len(objects) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    return ob


def modifier(ob, kind, **settings):
    m = ob.modifiers.new(kind, kind)
    for k, v in settings.items():
        setattr(m, k, v)
    select_only(ob)
    bpy.ops.object.modifier_apply(modifier=m.name)


def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def plain(name, color, roughness=0.6, metallic=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = (*linear(color), 1)
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = roughness
    b.inputs["Metallic"].default_value = metallic
    if emit:
        b.inputs["Emission Color"].default_value = rgba
        b.inputs["Emission Strength"].default_value = emit
    return m


def paint(ob, material):
    ob.data.materials.clear()
    ob.data.materials.append(material)
    smooth(ob)
    return ob


def export(objects, name):
    select_only(*objects)
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "public/ornaments" / f"{name}.glb"), export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True, export_image_format="WEBP", export_image_quality=86,
        export_animations=False, export_vertex_color="NONE", export_tangents=False)
    bpy.ops.wm.save_as_mainfile(filepath=str(BUILD / f"{name}.blend"))


def preview(name, center_z, size, views=(0, 40, 90, 180), dark=False):
    """앞, 비스듬히, 옆, 뒤에서 본 확인용 그림"""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.02, 0.03, 0.09, 1) if dark else (0.55, 0.6, 0.72, 1)
    bg.inputs[1].default_value = 1.0 if dark else 0.75
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 2.2
    sun.data.angle = 0.3
    sun.rotation_euler = (0.8, -0.35, 0)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = size
    rig = bpy.data.objects.new("rig", None)
    for o in (sun, cam, rig):
        bpy.context.collection.objects.link(o)
    cam.parent = sun.parent = rig
    rig.location.z = center_z
    cam.location = (0, -20, 0)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    scene.camera = cam
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 480
    for a in views:
        rig.rotation_euler.z = math.radians(a)
        scene.render.filepath = str(BUILD / f"{name}-{a}.png")
        bpy.ops.render.render(write_still=True)
