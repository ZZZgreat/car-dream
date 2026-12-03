import bpy
import math
import random
from mathutils import Vector

import carlib as C

BOARD_TOP = 0.46


# ---------------------------------------------------------------- basics


def look_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def reset(w, h, ambient='#CFE3EF', ambient_strength=0.45):
    C._MAT_CACHE.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0.0
    try:
        sc.eevee.taa_render_samples = 32
    except Exception:
        pass
    world = bpy.data.worlds.new("W")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (*C.lin(ambient), 1)
    bg.inputs[1].default_value = ambient_strength
    return sc


def sphere(name, x, y, z, sx, sy, sz, mat, segments=20, rings=12, shade=50):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1,
                                         location=(x, y, z))
    ob = bpy.context.object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    C._shade(ob, shade)
    return ob


def cyl(name, x, y, z, r, depth, mat, axis='Z', verts=24, shade=50):
    rot = (0, 0, 0)
    if axis == 'X':
        rot = (0, math.pi / 2, 0)
    elif axis == 'Y':
        rot = (math.pi / 2, 0, 0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth,
                                        location=(x, y, z), rotation=rot)
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(mat)
    C._shade(ob, shade)
    return ob


def cone(name, x, y, z, r, h, mat, verts=10, shade=30):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0.0, depth=h,
                                    location=(x, y, z + h / 2))
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(mat)
    C._shade(ob, shade)
    return ob


def box(name, x, y, z, w, l, h, mat, bevel=None, rot=(0, 0, 0), shade=30):
    return C.rbox(name, w, l, h, (x, y, z), mat,
                  bevel=bevel, rot=rot, shade=shade)


# ---------------------------------------------------------------- sky


def sky_dome(top, mid, bottom, sun_pos, sun_color='#FFF3CF', sun_radius=3.2, sun_strength=3.0):
    mat = bpy.data.materials.new("sky")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value = -6.0
    mr.inputs[2].default_value = 42.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = 'EASE'
    e0, e1 = ramp.color_ramp.elements
    e0.position = 0.0
    e0.color = (*C.lin(bottom), 1)
    e1.position = 0.22
    e1.color = (*C.lin(mid), 1)
    e2 = ramp.color_ramp.elements.new(0.72)
    e2.color = (*C.lin(top), 1)
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mr.inputs[0])
    nt.links.new(mr.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])

    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=70, location=(0, 0, 0))
    dome = bpy.context.object
    dome.name = "skydome"
    dome.data.materials.append(mat)
    dome.visible_shadow = False

    sphere("sun", sun_pos[0], sun_pos[1], sun_pos[2], sun_radius, sun_radius, sun_radius,
           C.glow_mat(sun_color, sun_strength), segments=24, rings=16)


def cloud(x, y, z, s, name, mat):
    for i, (dx, dy, dz, k) in enumerate([
        (-0.9, 0, 0, 0.7), (0, 0, 0.18, 1.0), (0.95, 0.1, -0.05, 0.75), (1.7, 0, 0.02, 0.5)
    ]):
        sphere(f"{name}{i}", x + dx * s, y + dy * s, z + dz * s,
               s * k, s * k * 0.7, s * k * 0.55, mat, segments=18, rings=10)


def sky_backdrop(bottom, mid, top, y=36.0, width=200.0, height=64.0, base_z=18.0):
    """A painted sky plane far behind the diorama so the horizon always reads."""
    mat = bpy.data.materials.new("backdrop")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = 'EASE'
    e0, e1 = ramp.color_ramp.elements
    e0.position = 0.18
    e0.color = (*C.lin(bottom), 1)
    e1.position = 0.42
    e1.color = (*C.lin(mid), 1)
    e2 = ramp.color_ramp.elements.new(0.80)
    e2.color = (*C.lin(top), 1)
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Y'], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])

    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, y, base_z))
    ob = bpy.context.object
    ob.name = "backdrop"
    ob.scale = (width, height, 1)
    ob.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    return ob


# ---------------------------------------------------------------- terrain


def terrain(color, size=90):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    ob = bpy.context.object
    ob.name = "terrain"
    ob.data.materials.append(C.toon_mat(color, rim=0.0))
    return ob


def hill(x, y, sx, sy, sz, color, z=0.0):
    sphere("hill", x, y, z, sx, sy, sz, C.toon_mat(color, rim=0.0), segments=24, rings=14)


def mountain(x, y, r, h, color, snow=None):
    cone("mtn", x, y, 0, r, h, C.toon_mat(color, rim=0.0), verts=9, shade=20)
    if snow:
        cone("mtnsnow", x, y + 0.02, h * 0.55, r * 0.52, h * 0.46,
             C.toon_mat(snow, rim=0.0), verts=9, shade=20)


def pine(x, y, s, leaf='#4F7D63', snow=False, name="pine"):
    cyl(name + "t", x, y, s * 0.45, s * 0.075, s * 0.9, C.toon_mat('#7A5A3C'), verts=8)
    for i, (dz, r, h) in enumerate([(0.15, 0.42, 0.62), (0.42, 0.33, 0.55), (0.66, 0.22, 0.45)]):
        cone(f"{name}c{i}", x, y, s * dz, s * r, s * h,
             C.toon_mat(leaf if i < 2 else '#6BA383'), verts=9, shade=22)
    if snow:
        for i, (dz, r) in enumerate([(0.52, 0.26), (0.76, 0.16)]):
            cone(f"{name}s{i}", x, y, s * dz, s * r, s * 0.16,
                 C.toon_mat('#F2F6F8'), verts=9, shade=20)


def roundtree(x, y, s, leaf='#6FA85E', name="tree"):
    cyl(name + "t", x, y, s * 0.8, s * 0.09, s * 1.6, C.toon_mat('#8A6242'), verts=8)
    sphere(name + "a", x, y, s * 1.95, s * 0.62, s * 0.58, s * 0.55, C.toon_mat(leaf), segments=18, rings=10)
    sphere(name + "b", x - s * 0.42, y + s * 0.12, s * 1.7, s * 0.4, s * 0.36, s * 0.36,
           C.toon_mat(leaf), segments=16, rings=8)
    sphere(name + "c", x + s * 0.4, y - s * 0.1, s * 1.72, s * 0.36, s * 0.34, s * 0.34,
           C.toon_mat(leaf), segments=16, rings=8)


def fence(x0, y0, x1, y1, s=1.0, color='#B08A5E', count=8):
    mat = C.toon_mat(color)
    for i in range(count + 1):
        t = i / count
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        box(f"post{i}", x, y, s * 0.42, s * 0.09, s * 0.09, s * 0.84, mat, bevel=s * 0.02)
    dx, dy = x1 - x0, y1 - y0
    ln = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    for z in (s * 0.3, s * 0.62):
        box("rail", (x0 + x1) / 2, (y0 + y1) / 2, z, ln, s * 0.07, s * 0.09,
            mat, bevel=s * 0.015, rot=(0, 0, ang))


# ---------------------------------------------------------------- board


def dirt_road(points, gap=0.62, width=0.30, color='#B79A6C'):
    mat = C.toon_mat(color, rim=0.0)
    for i in range(len(points) - 1):
        x0, y0 = points[i]
        x1, y1 = points[i + 1]
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy)
        if ln < 0.001:
            continue
        ang = math.atan2(dy, dx)
        px, py = -dy / ln, dx / ln
        for s in (-1, 1):
            box(f"track{i}{s}", (x0 + x1) / 2 + px * gap / 2 * s,
                (y0 + y1) / 2 + py * gap / 2 * s, 0.008,
                ln + 0.1, width, 0.012, mat, bevel=0.006, rot=(0, 0, ang))


def road(points, width=1.1, color='#CDB489', rut='#B39668', gap=0.55):
    mat = C.toon_mat(color, rim=0.0)
    rmat = C.toon_mat(rut, rim=0.0)
    for i in range(len(points) - 1):
        x0, y0 = points[i]
        x1, y1 = points[i + 1]
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy)
        if ln < 0.001:
            continue
        ang = math.atan2(dy, dx)
        px, py = -dy / ln, dx / ln
        box(f"road{i}", (x0 + x1) / 2, (y0 + y1) / 2, 0.006,
            ln + 0.35, width, 0.010, mat, bevel=0.01, rot=(0, 0, ang))
        for s in (-1, 1):
            box(f"rut{i}{s}", (x0 + x1) / 2 + px * gap / 2 * s,
                (y0 + y1) / 2 + py * gap / 2 * s, 0.012,
                ln + 0.25, 0.16, 0.008, rmat, bevel=0.02, rot=(0, 0, ang))


def build_board(cols, rows, tile_colors, plinth='#8A6A4A', rim='#EFE3C8', topcolor=None):
    """5x5-ish tile board. Returns top Z."""
    gap = 0.045
    size = cols * (1 + gap) + 0.55
    depth = rows * (1 + gap) + 0.55
    base = box("boardbase", 0, 0, 0.22, size, depth, 0.44,
               C.toon_mat(plinth), bevel=0.10)
    top = C.toon_mat(topcolor or '#EFE3C8')
    box("boardrim", 0, 0, 0.43, size, depth, 0.055, top, bevel=0.02)

    rng = random.Random(7)
    for r in range(rows):
        for c in range(cols):
            x = (c - (cols - 1) / 2) * (1 + gap)
            y = (r - (rows - 1) / 2) * (1 + gap)
            col = tile_colors[r % len(tile_colors)][c % len(tile_colors[0])] if isinstance(tile_colors[0], list) else tile_colors[(r + c) % len(tile_colors)]
            jitter = rng.uniform(-0.02, 0.02)
            box(f"tile_{r}_{c}", x, y, BOARD_TOP - 0.03, 0.985, 0.985, 0.075,
                C.toon_mat(col, rim=0.0), bevel=0.03)
    return BOARD_TOP


def tile_xy(col, row, cols, rows):
    return ((col - (cols - 1) / 2) * 1.045, (row - (rows - 1) / 2) * 1.045)


# ---------------------------------------------------------------- props


def street_lamp(x, y, s=1.0):
    dark = C.toon_mat('#4C5058')
    cyl("lamp", x, y, s * 1.1, s * 0.055, s * 2.2, dark, verts=10)
    cyl("lamparm", x + s * 0.18, y, s * 2.15, s * 0.04, s * 0.42, dark, axis='X', verts=8)
    sphere("lampglow", x + s * 0.36, y, s * 2.05, s * 0.16, s * 0.16, s * 0.16,
           C.glow_mat('#FFE3A8', 2.0), segments=16, rings=8)
    cyl("lampcap", x + s * 0.36, y, s * 2.22, s * 0.20, s * 0.08, dark, verts=12)


def traffic_light(x, y, s=1.0):
    dark = C.toon_mat('#3F444C')
    cyl("tlpole", x, y, s * 0.95, s * 0.06, s * 1.9, dark, verts=10)
    box("tlbox", x, y, s * 1.85, s * 0.26, s * 0.16, s * 0.62, dark, bevel=s * 0.03)
    for i, col in enumerate(['#E05B4A', '#F2C14E', '#6FBF8A']):
        sphere(f"tl{i}", x, y - s * 0.10, s * (2.05 - i * 0.18), s * 0.06, s * 0.05, s * 0.06,
               C.glow_mat(col, 1.5), segments=10, rings=6)


def building(x, y, w, d, h, body='#D9CBB8', roof='#C06A5A', windows=True):
    bmat = C.toon_mat(body)
    box("bld", x, y, h / 2, w, d, h, bmat, bevel=0.05)
    box("bldroof", x, y, h + 0.22, w * 1.10, d * 1.10, 0.44, C.toon_mat(roof), bevel=0.08)
    box("bldunit", x + w * 0.22, y + d * 0.15, h + 0.65, w * 0.30, d * 0.30, 0.6,
        C.toon_mat('#B8A892'), bevel=0.05)
    if windows:
        warm = C.glow_mat('#FFE7B0', 1.0)
        cool = C.toon_mat('#7C93A6', rim=0.3)
        rows = max(1, int(h / 1.5))
        cols = max(1, int(w / 1.1))
        for r in range(rows):
            for c in range(cols):
                if (r + c) % 3 == 0:
                    continue
                wx = x - w / 2 + (c + 0.5) * (w / cols)
                wz = 0.9 + r * 1.45
                mat = warm if (r + c) % 4 == 1 else cool
                box("win", wx, y - d / 2 - 0.01, wz, w / cols * 0.46, 0.02, 0.55, mat, bevel=0.01)


def windmill(x, y, s=1.0):
    body = C.toon_mat('#EFE3C8')
    wood = C.toon_mat('#B08A5E')
    sail = C.toon_mat('#F6EEDC')
    cyl("wmill", x, y, s * 0.9, s * 0.16, s * 1.8, body, verts=10)
    cone("wmroof", x, y, s * 1.8, s * 0.24, s * 0.4, C.toon_mat('#C06A5A'), verts=10)
    hub_z = s * 1.9
    cyl("wmhub", x, y - s * 0.24, hub_z, s * 0.07, s * 0.10, wood, axis='Y', verts=10)
    for i in range(4):
        ang = i * math.pi / 2 + math.pi / 4
        bx = x + math.cos(ang) * s * 0.44
        bz = hub_z + math.sin(ang) * s * 0.44
        box("blade", bx, y - s * 0.26, bz, s * 0.78, s * 0.04, s * 0.22,
            sail, bevel=0.012, rot=(0, -ang, 0))
        box("bladespar", x + math.cos(ang) * s * 0.50, y - s * 0.27,
            hub_z + math.sin(ang) * s * 0.50, s * 0.86, s * 0.03, s * 0.05,
            wood, bevel=0.008, rot=(0, -ang, 0))


def haybale(x, y, s=1.0):
    cyl("hay", x, y, s * 0.28, s * 0.32, s * 0.55, C.toon_mat('#E8C46A'), axis='X', verts=14)
    cyl("hay2", x + s * 0.5, y + s * 0.2, s * 0.24, s * 0.28, s * 0.5, C.toon_mat('#DDB85A'), axis='X', verts=14)


def sheep(x, y, s=1.0):
    white = C.toon_mat('#F2EFE4')
    dark = C.toon_mat('#4A4038')
    sphere("sheep", x, y, s * 0.42, s * 0.34, s * 0.42, s * 0.3, white, segments=16, rings=9)
    sphere("sheeph", x - s * 0.34, y, s * 0.44, s * 0.14, s * 0.15, s * 0.14, dark, segments=12, rings=8)
    for i, (dx, dy) in enumerate([(-0.18, -0.14), (0.18, -0.14), (-0.18, 0.14), (0.18, 0.14)]):
        cyl(f"leg{i}", x + dx * s, y + dy * s, s * 0.16, s * 0.035, s * 0.32, dark, verts=6)


def cactus(x, y, s=1.0, name="cactus"):
    green = C.toon_mat('#6FA85E')
    cyl(name, x, y, s * 0.7, s * 0.11, s * 1.4, green, verts=10)
    cyl(name + "a", x + s * 0.18, y, s * 0.9, s * 0.07, s * 0.55, green, axis='X', verts=8)
    cyl(name + "b", x + s * 0.34, y, s * 1.15, s * 0.07, s * 0.5, green, verts=8)
    cyl(name + "c", x - s * 0.16, y, s * 0.75, s * 0.065, s * 0.4, green, axis='X', verts=8)


def rock(x, y, s, color='#B89A78', name="rock"):
    sphere(name, x, y, s * 0.35, s, s * 0.7, s * 0.55, C.toon_mat(color), segments=12, rings=8)


def signpost(x, y, s=1.0, text=''):
    wood = C.toon_mat('#B08A5E')
    cyl("signpole", x, y, s * 1.0, s * 0.06, s * 2.0, wood, verts=8)
    box("sign", x, y - s * 0.08, s * 1.75, s * 0.9, s * 0.06, s * 0.3,
        C.toon_mat('#EFE3C8'), bevel=s * 0.02)


def lantern(x, y, s=1.0):
    dark = C.toon_mat('#4C5058')
    cyl("lanpole", x, y, s * 0.8, s * 0.05, s * 1.6, dark, verts=8)
    sphere("langlow", x, y, s * 1.7, s * 0.18, s * 0.18, s * 0.2,
           C.glow_mat('#FFD08A', 2.2), segments=14, rings=8)


def snowman(x, y, s=1.0):
    white = C.toon_mat('#F4F7F8')
    sphere("snow1", x, y, s * 0.35, s * 0.34, s * 0.34, s * 0.34, white, segments=16, rings=9)
    sphere("snow2", x, y, s * 0.82, s * 0.25, s * 0.25, s * 0.25, white, segments=16, rings=9)
    sphere("snow3", x, y, s * 1.18, s * 0.17, s * 0.17, s * 0.17, white, segments=16, rings=9)
    cyl("nose", x, y - s * 0.17, s * 1.18, s * 0.035, s * 0.2,
        C.toon_mat('#E8874A'), axis='Y', verts=8)


# ---------------------------------------------------------------- cars on board


def add_cars(cols, rows, cells, tiers, top_z=BOARD_TOP):
    names = []
    for i, (cell, tier) in enumerate(zip(cells, tiers)):
        style = C.STYLES[tier]
        L = 0.58 + i * 0.045
        col, row = cell
        x, y = tile_xy(col, row, cols, rows)
        yaw = math.radians([-6, 8, -3, 10, -9, 4, -12][i % 7])
        root = C.build_car(style, tier, L, prefix=f"b{i}_{tier}")
        C.place_car(root, x, y - 0.02, top_z + 0.008, yaw)
        names.append(root)
    return names
