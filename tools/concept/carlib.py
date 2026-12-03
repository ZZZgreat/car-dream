"""Car concept geometry + toon shading for Blender 5.3 (EEVEE).

Used only to produce pitch images for the new art direction.
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector

FONT_CN = r"C:\Windows\Fonts\msyhbd.ttc"

# ---------------------------------------------------------------- materials


def _srgb_to_linear(c):
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def lin(h):
    return _srgb_to_linear(hex_rgb(h))


_MAT_CACHE = {}


def toon_mat(color_hex, rim_hex='#BFE3FF', rim=0.0, name=None):
    """Banded toon material: diffuse -> shader-to-rgb -> constant ramp -> emission."""
    key = (color_hex, rim_hex, round(rim, 3))
    if key in _MAT_CACHE:
        return _MAT_CACHE[key]
    c = lin(color_hex)
    m = bpy.data.materials.new(name or f"toon_{color_hex}_{rim}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)

    diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
    diff.inputs[0].default_value = (*c, 1.0)
    diff.location = (-500, 0)

    s2 = nt.nodes.new("ShaderNodeShaderToRGB")
    s2.location = (-300, 0)

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-100, 0)
    ramp.color_ramp.interpolation = 'CONSTANT'
    e0, e1 = ramp.color_ramp.elements
    e0.position = 0.0
    e0.color = (c[0] * 0.52, c[1] * 0.52, c[2] * 0.60, 1.0)
    e1.position = 0.30
    e1.color = (*c, 1.0)
    e2 = ramp.color_ramp.elements.new(0.72)
    e2.color = (
        min(c[0] * 1.08 + 0.02, 1.0),
        min(c[1] * 1.08 + 0.02, 1.0),
        min(c[2] * 1.08 + 0.02, 1.0),
        1.0,
    )

    em = nt.nodes.new("ShaderNodeEmission")
    em.location = (200, 0)

    nt.links.new(diff.outputs[0], s2.inputs[0])
    nt.links.new(s2.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs[0])

    shader_out = em.outputs[0]
    if rim > 0:
        fres = nt.nodes.new("ShaderNodeFresnel")
        fres.location = (-100, -240)
        p = nt.nodes.new("ShaderNodeMath")
        p.operation = 'POWER'
        p.inputs[1].default_value = 4.0
        p.location = (80, -240)
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = rim
        mul.location = (240, -240)
        rim_em = nt.nodes.new("ShaderNodeEmission")
        rim_em.inputs[0].default_value = (*lin(rim_hex), 1.0)
        rim_em.location = (400, -240)
        add = nt.nodes.new("ShaderNodeAddShader")
        add.location = (480, 0)
        nt.links.new(fres.outputs[0], p.inputs[0])
        nt.links.new(p.outputs[0], mul.inputs[0])
        nt.links.new(mul.outputs[0], rim_em.inputs[1])
        nt.links.new(em.outputs[0], add.inputs[0])
        nt.links.new(rim_em.outputs[0], add.inputs[1])
        shader_out = add.outputs[0]

    nt.links.new(shader_out, out.inputs[0])
    _MAT_CACHE[key] = m
    return m


def glow_mat(color_hex, strength=2.0):
    key = ('glow', color_hex, strength)
    if key in _MAT_CACHE:
        return _MAT_CACHE[key]
    m = bpy.data.materials.new(f"glow_{color_hex}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = (*lin(color_hex), 1.0)
    em.inputs[1].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    _MAT_CACHE[key] = m
    return m


def flat_mat(color_hex, alpha=1.0):
    key = ('flat', color_hex, alpha)
    if key in _MAT_CACHE:
        return _MAT_CACHE[key]
    m = bpy.data.materials.new(f"flat_{color_hex}")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = (*lin(color_hex), 1.0)
    em.inputs[1].default_value = 1.0
    em.inputs[0].default_value = (*lin(color_hex), 1.0)
    nt.links.new(em.outputs[0], out.inputs[0])
    _MAT_CACHE[key] = m
    return m


# ---------------------------------------------------------------- geometry


def _shade(obj, angle=35):
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    except Exception:
        try:
            bpy.ops.object.shade_smooth()
        except Exception:
            pass


def _bevel(obj, width, segments=2, angle=30):
    mod = obj.modifiers.new("bevel", 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(angle)
    return mod


def rbox(name, w, l, h, loc, mat, bevel=None, rot=(0, 0, 0), shade=30):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.scale = (w, l, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    b = bevel if bevel is not None else min(w, l, h) * 0.32
    if b > 0.0005:
        _bevel(obj, b, 2, 28)
    _shade(obj, shade)
    return obj


def profile_body(name, pts, width, mat, bevel=None, shade=32):
    """Extrude a (y,z) silhouette across X. Front is -Y."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    left, right = [], []
    for (y, z) in pts:
        left.append(bm.verts.new((-width / 2, y, z)))
        right.append(bm.verts.new((width / 2, y, z)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((left[i], left[j], right[j], right[i]))
    bm.faces.new(tuple(reversed(left)))
    bm.faces.new(tuple(right))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    b = bevel if bevel is not None else 0.016 * max(1.0, width / 0.46)
    _bevel(obj, b, 2, 30)
    _shade(obj, shade)
    return obj


def wheel(name, x, y, r, width, tire, hub, hub_col='#E9DFC8', spokes=0, axis='X'):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24, radius=r, depth=width,
        location=(x, y, r), rotation=(0, math.pi / 2, 0)
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(tire)
    _shade(obj, 50)

    side = 1 if x >= 0 else -1
    hub_x = x + side * (width / 2 + 0.002)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=20, radius=r * 0.52, depth=width * 0.16,
        location=(hub_x, y, r), rotation=(0, math.pi / 2, 0)
    )
    cap = bpy.context.object
    cap.name = name + "_hub"
    cap.data.materials.append(hub)
    _shade(cap, 50)

    if spokes:
        for i in range(spokes):
            ang = (i / spokes) * math.pi * 2
            px = hub_x + side * 0.004
            py = y + math.cos(ang) * r * 0.30
            pz = r + math.sin(ang) * r * 0.30
            rbox(
                name + f"_spoke{i}", 0.006, r * 0.62, r * 0.12,
                (px, py, pz), hub,
                bevel=r * 0.03, rot=(ang + math.pi / 2, 0, 0)
            )

    # small center cap
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=r * 0.14, depth=width * 0.2,
        location=(hub_x + side * 0.004, y, r), rotation=(0, math.pi / 2, 0)
    )
    dot = bpy.context.object
    dot.name = name + "_cap"
    dot.data.materials.append(flat_mat(hub_col))
    return obj


def thin_panel(name, w, l, thick, loc, mat, rot=(0, 0, 0), bevel=0.004):
    return rbox(name, w, l, thick, loc, mat, bevel=bevel, rot=rot, shade=40)


def text3d(body, loc, size, mat, rot=(math.radians(90), 0, 0), font=None, align='CENTER'):
    curve = bpy.data.curves.new(type='FONT', name="txt")
    curve.body = body
    curve.size = size
    curve.align_x = align
    curve.align_y = 'CENTER'
    if font and os.path.exists(font):
        try:
            curve.font = bpy.data.fonts.load(font)
        except Exception:
            pass
    obj = bpy.data.objects.new("txt_" + body, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------- palettes

PALETTES = {
    1:  ('#F2C14E', '#E8603C', '#8A6A2F'),
    2:  ('#F2E3C6', '#7FB8A8', '#BFAE8E'),
    3:  ('#E8874A', '#F5E2C4', '#8A4420'),
    4:  ('#8FB8D9', '#E8B44A', '#4F7391'),
    5:  ('#5FBFAE', '#F2E3C6', '#2F6E63'),
    6:  ('#8A7AC8', '#F2C14E', '#4A3E78'),
    7:  ('#8FC9A8', '#E8B44A', '#4F7D63'),
    8:  ('#F2E3C6', '#E8A0A8', '#BFAE8E'),
    9:  ('#C8534A', '#F2D9A8', '#7D2F2A'),
    10: ('#8FB8D9', '#EFE3C8', '#4F7391'),
    11: ('#8A9A6B', '#3E3A38', '#4E5A3A'),
    12: ('#D97840', '#F5E2C4', '#8A4420'),
    13: ('#4A6FA5', '#DCE6EA', '#263E60'),
    14: ('#E8E3D6', '#C9A227', '#A79F8E'),
    15: ('#C8402F', '#2A2A2E', '#741D16'),
    16: ('#D9B36C', '#FFF2D0', '#8A6A2F'),
    17: ('#9FB8CC', '#E8B44A', '#4F6A80'),
    18: ('#EFE9DF', '#C9A227', '#A89F8F'),
    19: ('#7FD9CF', '#E8FFF8', '#2F7A74'),
    20: ('#F0DFB0', '#FFF4D0', '#9A7A3A'),
}

TIRE = '#3B3B44'
TIRE_LIGHT = '#55505A'
GLASS = '#5C7180'
GLASS_DARK = '#465B69'

STYLES = {
    1: 'tri', 2: 'van', 3: 'hatch', 4: 'pickup', 5: 'buggy',
    6: 'rally', 7: 'truck', 8: 'bubble', 9: 'beetle', 10: 'wagon',
    11: 'jeep', 12: 'coupe', 13: 'gt', 14: 'convertible', 15: 'super',
    16: 'limo', 17: 'hyper', 18: 'luxgt', 19: 'concept', 20: 'legend',
}


# ---------------------------------------------------------------- profiles

def prof(style):
    """Normalized (y,z) silhouette. y: -0.5 front .. +0.5 rear, z up."""
    P = {
        'tri': [(-0.50, 0.06), (-0.50, 0.19), (-0.42, 0.23), (-0.30, 0.28), (-0.18, 0.39),
                (-0.06, 0.39), (0.02, 0.28), (0.14, 0.23), (0.50, 0.21), (0.50, 0.06)],
        'van': [(-0.50, 0.06), (-0.50, 0.15), (-0.48, 0.25), (-0.40, 0.31), (-0.24, 0.36),
                (-0.12, 0.48), (0.28, 0.48), (0.44, 0.43), (0.50, 0.32), (0.50, 0.06)],
        'hatch': [(-0.50, 0.06), (-0.50, 0.17), (-0.46, 0.22), (-0.34, 0.26), (-0.20, 0.29),
                  (-0.08, 0.39), (0.10, 0.40), (0.26, 0.36), (0.40, 0.29), (0.48, 0.22),
                  (0.50, 0.14), (0.50, 0.06)],
        'pickup': [(-0.50, 0.06), (-0.50, 0.20), (-0.46, 0.25), (-0.36, 0.27), (-0.26, 0.32),
                   (-0.16, 0.42), (0.02, 0.42), (0.10, 0.31), (0.22, 0.28), (0.50, 0.26),
                   (0.50, 0.06)],
        'buggy': [(-0.48, 0.06), (-0.48, 0.16), (-0.40, 0.22), (-0.26, 0.24), (-0.12, 0.22),
                  (0.12, 0.22), (0.28, 0.24), (0.40, 0.22), (0.48, 0.18), (0.48, 0.06)],
        'rally': [(-0.50, 0.06), (-0.50, 0.17), (-0.46, 0.22), (-0.34, 0.26), (-0.20, 0.29),
                  (-0.08, 0.39), (0.10, 0.40), (0.26, 0.36), (0.40, 0.29), (0.48, 0.22),
                  (0.50, 0.14), (0.50, 0.06)],
        'truck': [(-0.50, 0.06), (-0.50, 0.18), (-0.44, 0.23), (-0.34, 0.28), (-0.28, 0.40),
                  (-0.12, 0.40), (-0.06, 0.29), (0.06, 0.24), (0.50, 0.22), (0.50, 0.06)],
        'bubble': [(-0.46, 0.06), (-0.46, 0.16), (-0.40, 0.23), (-0.30, 0.27), (-0.20, 0.35),
                   (-0.06, 0.42), (0.12, 0.42), (0.26, 0.35), (0.38, 0.27), (0.46, 0.18),
                   (0.46, 0.06)],
        'beetle': [(-0.48, 0.06), (-0.48, 0.16), (-0.42, 0.21), (-0.32, 0.24), (-0.20, 0.31),
                   (-0.06, 0.38), (0.10, 0.38), (0.24, 0.32), (0.36, 0.25), (0.44, 0.19),
                   (0.48, 0.13), (0.48, 0.06)],
        'wagon': [(-0.50, 0.06), (-0.50, 0.17), (-0.46, 0.22), (-0.32, 0.26), (-0.18, 0.29),
                  (-0.06, 0.39), (0.30, 0.40), (0.44, 0.35), (0.49, 0.26), (0.50, 0.14),
                  (0.50, 0.06)],
        'jeep': [(-0.50, 0.06), (-0.50, 0.22), (-0.46, 0.29), (-0.40, 0.32), (-0.38, 0.44),
                 (-0.10, 0.44), (-0.06, 0.34), (0.22, 0.34), (0.26, 0.45), (0.44, 0.45),
                 (0.48, 0.34), (0.50, 0.20), (0.50, 0.06)],
        'coupe': [(-0.50, 0.06), (-0.50, 0.13), (-0.44, 0.18), (-0.32, 0.21), (-0.18, 0.25),
                  (-0.06, 0.35), (0.14, 0.35), (0.30, 0.30), (0.44, 0.23), (0.50, 0.16),
                  (0.50, 0.06)],
        'gt': [(-0.50, 0.06), (-0.50, 0.13), (-0.44, 0.18), (-0.30, 0.21), (-0.16, 0.25),
               (-0.04, 0.35), (0.18, 0.35), (0.36, 0.30), (0.48, 0.21), (0.50, 0.14),
               (0.50, 0.06)],
        'convertible': [(-0.50, 0.06), (-0.50, 0.14), (-0.44, 0.19), (-0.30, 0.22), (-0.16, 0.25),
                        (0.10, 0.25), (0.28, 0.23), (0.44, 0.21), (0.50, 0.16), (0.50, 0.06)],
        'super': [(-0.50, 0.05), (-0.50, 0.11), (-0.40, 0.15), (-0.26, 0.18), (-0.12, 0.23),
                  (0.02, 0.30), (0.18, 0.28), (0.34, 0.22), (0.46, 0.16), (0.50, 0.11),
                  (0.50, 0.05)],
        'limo': [(-0.50, 0.06), (-0.50, 0.16), (-0.47, 0.21), (-0.42, 0.24), (-0.38, 0.31),
                 (-0.26, 0.34), (0.28, 0.34), (0.38, 0.31), (0.44, 0.25), (0.49, 0.18),
                 (0.50, 0.13), (0.50, 0.06)],
        'hyper': [(-0.50, 0.05), (-0.50, 0.10), (-0.42, 0.14), (-0.28, 0.17), (-0.14, 0.22),
                  (-0.02, 0.30), (0.12, 0.28), (0.28, 0.21), (0.44, 0.15), (0.50, 0.10),
                  (0.50, 0.05)],
        'luxgt': [(-0.50, 0.06), (-0.50, 0.13), (-0.44, 0.18), (-0.30, 0.21), (-0.18, 0.25),
                  (-0.06, 0.33), (0.18, 0.33), (0.36, 0.29), (0.46, 0.23), (0.50, 0.16),
                  (0.50, 0.06)],
        'concept': [(-0.48, 0.06), (-0.48, 0.14), (-0.42, 0.20), (-0.30, 0.25), (-0.16, 0.31),
                    (0.02, 0.35), (0.20, 0.33), (0.34, 0.26), (0.46, 0.19), (0.48, 0.12),
                    (0.48, 0.06)],
        'legend': [(-0.50, 0.06), (-0.50, 0.14), (-0.44, 0.19), (-0.32, 0.23), (-0.20, 0.27),
                   (-0.06, 0.34), (0.16, 0.35), (0.32, 0.31), (0.44, 0.23), (0.49, 0.16),
                   (0.50, 0.10), (0.50, 0.06)],
    }
    return P[style]


# ---------------------------------------------------------------- build

WINDOWS = {
    'tri':           {'ws': ((-0.30, 0.28), (-0.18, 0.38)), 'side': (-0.27, -0.10, 0.27, 0.37)},
    'van':           {'ws': ((-0.42, 0.29), (-0.12, 0.47)), 'side': (-0.36, 0.40, 0.29, 0.44), 'rw': ((0.44, 0.42), (0.49, 0.32))},
    'hatch':         {'ws': ((-0.35, 0.25), (-0.08, 0.38)), 'side': (-0.31, 0.25, 0.27, 0.37), 'rw': ((0.26, 0.35), (0.42, 0.28))},
    'pickup':        {'ws': ((-0.36, 0.27), (-0.15, 0.41)), 'side': (-0.32, 0.06, 0.28, 0.39)},
    'buggy':         {'ws': ((-0.34, 0.21), (-0.22, 0.32)), 'side': None},
    'rally':         {'ws': ((-0.35, 0.25), (-0.08, 0.38)), 'side': (-0.31, 0.25, 0.27, 0.37), 'rw': ((0.28, 0.35), (0.42, 0.28))},
    'truck':         {'ws': ((-0.35, 0.29), (-0.28, 0.39)), 'side': (-0.32, -0.12, 0.28, 0.38)},
    'bubble':        {'ws': ((-0.28, 0.26), (-0.04, 0.40)), 'side': (-0.24, 0.22, 0.26, 0.39), 'rw': ((0.24, 0.35), (0.37, 0.28))},
    'beetle':        {'ws': ((-0.33, 0.24), (-0.06, 0.37)), 'side': (-0.28, 0.20, 0.26, 0.35), 'rw': ((0.24, 0.31), (0.35, 0.25))},
    'wagon':         {'ws': ((-0.33, 0.25), (-0.06, 0.38)), 'side': (-0.30, 0.38, 0.27, 0.37), 'rw': ((0.42, 0.34), (0.48, 0.26))},
    'jeep':          {'ws': ((-0.39, 0.31), (-0.10, 0.43)), 'side': (-0.34, 0.20, 0.34, 0.42), 'rw': ((0.28, 0.44), (0.43, 0.34))},
    'coupe':         {'ws': ((-0.32, 0.21), (-0.06, 0.34)), 'side': (-0.28, 0.18, 0.24, 0.33), 'rw': ((0.15, 0.34), (0.44, 0.23))},
    'gt':            {'ws': ((-0.32, 0.21), (-0.04, 0.34)), 'side': (-0.28, 0.24, 0.24, 0.33), 'rw': ((0.20, 0.34), (0.46, 0.22))},
    'convertible':   {'ws': ((-0.32, 0.22), (-0.20, 0.33)), 'side': None},
    'super':         {'ws': ((-0.28, 0.18), (0.00, 0.30)), 'side': (-0.24, 0.10, 0.19, 0.27)},
    'limo':          {'ws': ((-0.42, 0.24), (-0.27, 0.34)), 'side': (-0.36, 0.34, 0.25, 0.33), 'rw': ((0.38, 0.31), (0.44, 0.25))},
    'hyper':         {'ws': ((-0.30, 0.16), (-0.02, 0.29)), 'side': (-0.24, 0.06, 0.17, 0.26)},
    'luxgt':         {'ws': ((-0.32, 0.21), (-0.05, 0.33)), 'side': (-0.28, 0.28, 0.24, 0.31), 'rw': ((0.22, 0.32), (0.44, 0.23))},
    'concept':       {'ws': ((-0.34, 0.23), (-0.02, 0.34)), 'side': (-0.30, 0.24, 0.25, 0.33), 'rw': ((0.12, 0.33), (0.42, 0.23))},
    'legend':        {'ws': ((-0.33, 0.22), (-0.04, 0.34)), 'side': (-0.29, 0.28, 0.24, 0.32), 'rw': ((0.18, 0.34), (0.44, 0.24))},
}

WHEELS = {
    'tri': dict(r=0.095, w=0.075, fy=-0.34, ry=0.30, tri=True),
    'van': dict(r=0.105, w=0.075, fy=-0.31, ry=0.30),
    'hatch': dict(r=0.108, w=0.078, fy=-0.31, ry=0.30),
    'pickup': dict(r=0.115, w=0.082, fy=-0.31, ry=0.30),
    'buggy': dict(r=0.145, w=0.095, fy=-0.32, ry=0.32),
    'rally': dict(r=0.115, w=0.082, fy=-0.31, ry=0.30),
    'truck': dict(r=0.110, w=0.078, fy=-0.32, ry=0.30),
    'bubble': dict(r=0.105, w=0.078, fy=-0.29, ry=0.29),
    'beetle': dict(r=0.110, w=0.080, fy=-0.30, ry=0.30),
    'wagon': dict(r=0.112, w=0.078, fy=-0.31, ry=0.31),
    'jeep': dict(r=0.140, w=0.090, fy=-0.31, ry=0.31),
    'coupe': dict(r=0.115, w=0.082, fy=-0.31, ry=0.31),
    'gt': dict(r=0.115, w=0.082, fy=-0.31, ry=0.31),
    'convertible': dict(r=0.116, w=0.082, fy=-0.31, ry=0.31),
    'super': dict(r=0.120, w=0.090, fy=-0.31, ry=0.30),
    'limo': dict(r=0.108, w=0.075, fy=-0.32, ry=0.32),
    'hyper': dict(r=0.122, w=0.092, fy=-0.31, ry=0.30),
    'luxgt': dict(r=0.113, w=0.080, fy=-0.31, ry=0.31),
    'concept': dict(r=0.112, w=0.082, fy=-0.30, ry=0.30),
    'legend': dict(r=0.115, w=0.082, fy=-0.30, ry=0.30),
}

WIDTHS = {
    'tri': 0.42, 'van': 0.47, 'hatch': 0.44, 'pickup': 0.46, 'buggy': 0.48,
    'rally': 0.45, 'truck': 0.44, 'bubble': 0.47, 'beetle': 0.45, 'wagon': 0.46,
    'jeep': 0.47, 'coupe': 0.46, 'gt': 0.46, 'convertible': 0.46, 'super': 0.50,
    'limo': 0.46, 'hyper': 0.51, 'luxgt': 0.46, 'concept': 0.49, 'legend': 0.47,
}

ROUND_LIGHTS = {'tri', 'van', 'hatch', 'bubble', 'beetle', 'truck', 'concept', 'legend'}


def build_car(style, tier, L, prefix=None, tails=True):
    """Build a car at origin, nose towards -Y, ground at z=0. Returns root empty."""
    prefix = prefix or f"{style}{tier}"
    before = set(bpy.data.objects)
    body_hex, accent_hex, dark_hex = PALETTES[tier]
    body = toon_mat(body_hex, rim=0.30)
    accent = toon_mat(accent_hex, rim=0.30)
    darkc = toon_mat(dark_hex)
    tire = toon_mat(TIRE)
    hub = toon_mat(accent_hex, rim=0.5)
    glass = toon_mat(GLASS, rim=0.55)
    glass_dark = toon_mat(GLASS_DARK, rim=0.3)
    chrome = toon_mat('#DCE6EA', rim=0.8)

    W = WIDTHS[style] * L
    pts = [(y * L, z * L) for (y, z) in prof(style)]
    profile_body(prefix + "_body", pts, W, body, bevel=0.018 * L)

    # ---- wheels
    wh = WHEELS[style]
    r, ww = wh['r'] * L, wh['w'] * L
    wx = W / 2 - 0.015 * L
    spokes = 5 if tier >= 12 else 0
    if wh.get('tri'):
        wheel(prefix + "_wf", 0, wh['fy'] * L, r, ww, tire, hub, spokes=0)
        wheel(prefix + "_wl", -wx, wh['ry'] * L, r, ww, tire, hub, spokes=0)
        wheel(prefix + "_wr", wx, wh['ry'] * L, r, ww, tire, hub, spokes=0)
    else:
        for sx in (-wx, wx):
            wheel(prefix + "_wf" + ("l" if sx < 0 else "r"), sx, wh['fy'] * L, r, ww, tire, hub, spokes=spokes)
            wheel(prefix + "_wr" + ("l" if sx < 0 else "r"), sx, wh['ry'] * L, r, ww, tire, hub, spokes=spokes)

    # ---- glass
    win = WINDOWS[style]
    ws = win.get('ws')
    if ws:
        (y1, z1), (y2, z2) = ws
        dy, dz = (y2 - y1) * L, (z2 - z1) * L
        ln = math.hypot(dy, dz)
        ang = math.atan2(dz, dy)
        nlen = math.hypot(dz, dy) or 1
        ny, nz = -dz / nlen, dy / nlen
        mid_y = (y1 + y2) / 2 * L + ny * 0.006 * L
        mid_z = (z1 + z2) / 2 * L + nz * 0.006 * L
        rbox(prefix + "_ws", W * 0.68, ln, 0.014 * L,
             (0, mid_y, mid_z), glass,
             bevel=0.006 * L, rot=(ang, 0, 0), shade=45)
    rw = win.get('rw')
    if rw:
        (y1, z1), (y2, z2) = rw
        dy, dz = (y2 - y1) * L, (z2 - z1) * L
        ln = math.hypot(dy, dz)
        ang = math.atan2(dz, dy)
        nlen = math.hypot(dz, dy) or 1
        ny, nz = -dz / nlen, dy / nlen
        mid_y = (y1 + y2) / 2 * L + ny * 0.006 * L
        mid_z = (z1 + z2) / 2 * L + nz * 0.006 * L
        rbox(prefix + "_rw", W * 0.62, ln, 0.013 * L,
             (0, mid_y, mid_z), glass_dark,
             bevel=0.005 * L, rot=(ang, 0, 0), shade=45)
    side = win.get('side')
    if side:
        y0, y1, z0, z1 = side
        cy, cz = (y0 + y1) / 2 * L, (z0 + z1) / 2 * L
        ln, hh = (y1 - y0) * L, (z1 - z0) * L
        for sx in (-1, 1):
            rbox(prefix + "_side" + ("l" if sx < 0 else "r"),
                 0.010 * L, ln, hh,
                 (sx * (W / 2 + 0.003 * L), cy, cz), glass,
                 bevel=0.005 * L, shade=45)
            # B pillar
            rbox(prefix + "_pillar" + ("l" if sx < 0 else "r"),
                 0.012 * L, 0.026 * L, hh * 1.04,
                 (sx * (W / 2 + 0.004 * L), cy + ln * 0.02, cz), body,
                 bevel=0.003 * L, shade=45)

    # ---- lights, bumpers, grille
    front_y = -0.5 * L
    rear_y = 0.5 * L
    lx = W * 0.33
    lz = 0.235 * L
    round_face = style in ROUND_LIGHTS
    for sx in (-1, 1):
        if round_face:
            ring = bpy.data.meshes.new("ring")
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=20, radius=0.040 * L, depth=0.014 * L,
                location=(sx * lx, front_y + 0.004 * L, lz),
                rotation=(math.pi / 2, 0, 0))
            ring_obj = bpy.context.object
            ring_obj.name = prefix + "_lampring"
            ring_obj.data.materials.append(chrome)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=20, radius=0.029 * L, depth=0.016 * L,
                location=(sx * lx, front_y - 0.002 * L, lz),
                rotation=(math.pi / 2, 0, 0))
            lens = bpy.context.object
            lens.name = prefix + "_lamp"
            lens.data.materials.append(glow_mat('#FFF0C8', 2.4))
        else:
            rbox(prefix + "_lamp", 0.075 * L, 0.016 * L, 0.042 * L,
                 (sx * lx, front_y + 0.002 * L, lz), glow_mat('#FFF0C8', 2.4),
                 bevel=0.006 * L)
        if tails:
            rbox(prefix + "_tail", 0.075 * L, 0.012 * L, 0.030 * L,
                 (sx * lx, rear_y - 0.010 * L, 0.155 * L), glow_mat('#E8584A', 1.4),
                 bevel=0.005 * L)

    # grille + bumpers
    rbox(prefix + "_grille", W * 0.34, 0.014 * L, 0.055 * L,
         (0, front_y + 0.002 * L, 0.175 * L), darkc, bevel=0.008 * L)
    for sy in (-1, 1):
        rbox(prefix + "_bumper", W * 1.01, 0.045 * L, 0.055 * L,
             (0, sy * 0.483 * L, 0.105 * L), accent, bevel=0.014 * L)

    # mirrors
    for sx in (-1, 1):
        rbox(prefix + "_mirror", 0.045 * L, 0.030 * L, 0.024 * L,
             (sx * (W / 2 + 0.020 * L), -0.11 * L, 0.30 * L), body, bevel=0.008 * L)
        rbox(prefix + "_mirrorarm", 0.022 * L, 0.012 * L, 0.010 * L,
             (sx * (W / 2 + 0.004 * L), -0.11 * L, 0.295 * L), darkc, bevel=0.002 * L)

    # ---- style extras
    _extras(prefix, style, tier, L, W, body, accent, darkc, chrome, glass, tire, hub)
    _make_root(prefix, before)
    return prefix + "_root"


def _make_root(prefix, before):
    empty = bpy.data.objects.new(prefix + "_root", None)
    bpy.context.collection.objects.link(empty)
    for ob in list(bpy.data.objects):
        if ob.name.startswith(prefix + "_") and ob is not empty:
            ob.parent = empty
    return empty


def _extras(prefix, style, tier, L, W, body, accent, darkc, chrome, glass, tire, hub):
    def rb(n, w, l, h, x, y, z, mat, bevel=None, rot=(0, 0, 0)):
        return rbox(prefix + "_" + n, w, l, h, (x * L, y * L, z * L), mat,
                    bevel=(bevel * L if bevel else None), rot=rot)

    if style == 'tri':
        rb('bed_l', 0.035, 0.36, 0.10, -W / L / 2 + 0.02, 0.30, 0.30, body)
        rb('bed_r', 0.035, 0.36, 0.10, W / L / 2 - 0.02, 0.30, 0.30, body)
        rb('bed_back', W / L * 0.9, 0.035, 0.10, 0, 0.47, 0.30, body)
        rb('crate1', 0.15, 0.15, 0.13, -0.04, 0.27, 0.36, accent)
        rb('crate2', 0.11, 0.12, 0.10, 0.05, 0.38, 0.34, body)
    elif style == 'van':
        for sx in (-1, 1):
            rb('rail', 0.022, 0.60, 0.022, sx * W / L * 0.30, 0.10, 0.56, darkc)
        for gy in (-0.10, 0.10, 0.30):
            rb('bar', W / L * 0.62, 0.018, 0.018, 0, gy, 0.56, darkc)
        for sx in (-1, 1):
            rb('stripe', 0.008, 0.70, 0.026, sx * (W / L / 2 + 0.004), 0.10, 0.315, accent)
        rb('vent', 0.20, 0.14, 0.05, 0, 0.22, 0.535, accent)
    elif style == 'pickup':
        for sx in (-1, 1):
            rb('bedrail', 0.030, 0.40, 0.075, sx * (W / L / 2 - 0.02), 0.29, 0.29, body)
        rb('tailgate', W / L * 0.9, 0.030, 0.075, 0, 0.48, 0.29, body)
        rb('crate', 0.20, 0.18, 0.16, -0.03, 0.30, 0.34, accent)
    elif style == 'buggy':
        for sx in (-1, 1):
            for gy in (-0.26, 0.16):
                rb('cage', 0.026, 0.026, 0.30, sx * W / L * 0.34, gy, 0.38, darkc)
            rb('cagetop', 0.026, 0.44, 0.026, sx * W / L * 0.34, -0.05, 0.53, darkc)
        rb('cagecross', W / L * 0.66, 0.024, 0.024, 0, 0.16, 0.50, darkc)
        rb('seat1', 0.14, 0.16, 0.09, -0.09, -0.02, 0.30, accent)
        rb('seat2', 0.14, 0.16, 0.09, 0.09, -0.02, 0.30, accent)
        rb('skid', W / L * 0.8, 0.10, 0.02, 0, -0.44, 0.10, chrome)
    elif style == 'rally':
        for sx in (-1, 1):
            rb('wingstrut', 0.022, 0.022, 0.10, sx * W / L * 0.30, 0.42, 0.48, darkc)
        rb('wing', W / L * 0.9, 0.10, 0.022, 0, 0.44, 0.535, body)
        rb('scoop', 0.22, 0.16, 0.055, 0, 0.10, 0.455, body)
        rb('hoodstripe', 0.10, 0.34, 0.008, 0, -0.33, 0.286, accent)
        for sx in (-1, 1):
            rb('sideflash', 0.008, 0.34, 0.05, sx * (W / L / 2 + 0.003), 0.02, 0.24, accent)
    elif style == 'truck':
        rb('bedplate', W / L * 0.94, 0.42, 0.035, 0, 0.28, 0.25, body)
        for sx in (-1, 1):
            rb('bedrail', 0.022, 0.42, 0.075, sx * W / L * 0.46, 0.28, 0.30, body)
        rb('tailgate', W / L * 0.94, 0.024, 0.075, 0, 0.48, 0.30, body)
        for i, (ax, ay) in enumerate([(-0.10, 0.20), (0.02, 0.26), (0.10, 0.36)]):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.055 * L, location=(ax * L, ay * L, 0.32 * L))
            ap = bpy.context.object
            ap.name = prefix + f"_apple{i}"
            ap.data.materials.append(glow_mat('#D9534A', 1.0) if i != 1 else accent)
            _shade(ap, 50)
    elif style == 'bubble':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=1, location=(0, 0.02 * L, 0.20 * L))
        dome = bpy.context.object
        dome.name = prefix + "_dome"
        dome.scale = (W * 0.56, L * 0.40, L * 0.30)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        dome.data.materials.append(body)
        _shade(dome, 50)
    elif style == 'beetle':
        for sx in (-1, 1):
            for gy in (-0.30, 0.30):
                bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1,
                                                     location=(sx * (W / 2 - 0.012 * L), gy * L, 0.105 * L))
                fen = bpy.context.object
                fen.name = prefix + "_fender"
                fen.scale = (0.055 * L, 0.135 * L, 0.085 * L)
                bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
                fen.data.materials.append(body)
                _shade(fen, 50)
        rb('chrome', W / L * 1.0, 0.04, 0.03, 0, -0.485, 0.12, chrome)
    elif style == 'wagon':
        rb('roofbox', W / L * 0.56, 0.58, 0.13, 0, 0.06, 0.535, accent)
        for sx in (-1, 1):
            rb('roofrail', 0.018, 0.66, 0.020, sx * W / L * 0.34, 0.02, 0.465, chrome)
    elif style == 'jeep':
        for sx in (-1, 1):
            rb('roofrail', 0.020, 0.66, 0.028, sx * W / L * 0.34, 0.04, 0.515, darkc)
        for gy in (-0.18, 0.06, 0.30):
            rb('roofbar', W / L * 0.70, 0.022, 0.022, 0, gy, 0.515, darkc)
        bpy.ops.mesh.primitive_cylinder_add(vertices=22, radius=0.105 * L, depth=0.055 * L,
                                            location=(0, 0.515 * L, 0.18 * L), rotation=(math.pi / 2, 0, 0))
        spare = bpy.context.object
        spare.name = prefix + "_spare"
        spare.data.materials.append(tire)
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.052 * L, depth=0.06 * L,
                                            location=(0, 0.535 * L, 0.18 * L), rotation=(math.pi / 2, 0, 0))
        shub = bpy.context.object
        shub.data.materials.append(hub)
        rb('bullbar', W / L * 0.9, 0.04, 0.04, 0, -0.52, 0.17, chrome)
        for sx in (-1, 1):
            rb('bullpost', 0.026, 0.026, 0.10, sx * W / L * 0.28, -0.52, 0.22, chrome)
    elif style in ('coupe', 'gt', 'luxgt'):
        for sx in (-1, 1):
            rb('vent', 0.008, 0.13, 0.045, sx * (W / L / 2 + 0.002), 0.10, 0.22, darkc)
    elif style == 'convertible':
        rb('seat1', 0.16, 0.16, 0.10, -0.10, 0.04, 0.30, accent)
        rb('seat2', 0.16, 0.16, 0.10, 0.10, 0.04, 0.30, accent)
        for sx in (-1, 1):
            rb('wsframe', 0.018, 0.018, 0.17, sx * W / L * 0.34, -0.20, 0.32, chrome,
               rot=(0.32, 0, 0))
        rb('tonneau', W / L * 0.82, 0.22, 0.03, 0, 0.34, 0.28, body)
    elif style == 'super':
        for sx in (-1, 1):
            rb('intake', 0.008, 0.18, 0.07, sx * (W / L / 2 + 0.002), 0.14, 0.19, darkc)
        rb('splitter', W / L * 0.96, 0.10, 0.022, 0, -0.49, 0.075, darkc)
    elif style == 'limo':
        for sx in (-1, 1):
            rb('chrome', 0.008, 0.80, 0.018, sx * (W / L / 2 + 0.003), 0.0, 0.265, chrome)
            rb('flagpole', 0.012, 0.012, 0.18, sx * W / L * 0.32, -0.40, 0.34, chrome)
            rb('flag', 0.006, 0.10, 0.06, sx * W / L * 0.32, -0.35, 0.40, accent)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.028 * L, location=(0, -0.46 * L, 0.30 * L))
        orn = bpy.context.object
        orn.name = prefix + "_orn"
        orn.data.materials.append(glow_mat('#FFF2C8', 1.5))
    elif style == 'hyper':
        for gy in (-0.02, 0.08, 0.18):
            rb('fin', W / L * 0.8, 0.018, 0.045, 0, gy, 0.10, darkc)
        rb('canopy', W / L * 0.44, 0.26, 0.03, 0, -0.04, 0.345, glass)
    elif style == 'concept':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=1, location=(0, 0.0, 0.19 * L))
        can = bpy.context.object
        can.name = prefix + "_canopy"
        can.scale = (W * 0.48, L * 0.36, L * 0.24)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        can.data.materials.append(glass)
        _shade(can, 50)
        rb('glow', W / L * 0.82, 0.62, 0.012, 0, 0.02, 0.055, glow_mat('#9CFFF0', 1.2))
    elif style == 'legend':
        for sx in (-1, 1):
            rb('wing', 0.20, 0.62, 0.026, sx * (W / L / 2 + 0.10), 0.04, 0.33, accent,
               rot=(0.08, sx * 0.22, sx * -0.28))
            rb('wingtip', 0.06, 0.20, 0.06, sx * (W / L / 2 + 0.20), 0.30, 0.38, body,
               rot=(0, sx * 0.22, sx * -0.28))
            rb('fin', 0.024, 0.24, 0.12, sx * (W / L / 2 + 0.012), 0.34, 0.33, body)
        rb('glow', W / L * 0.9, 0.66, 0.014, 0, 0.02, 0.055, glow_mat('#BFF6FF', 1.4))


def place_car(root_name, x, y, z=0.0, rot_z=0.0, scale=1.0):
    root = bpy.data.objects.get(root_name)
    if not root:
        return None
    root.location = (x, y, z)
    root.rotation_euler = (0, 0, rot_z)
    root.scale = (scale, scale, scale)
    return root

