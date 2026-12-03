import bpy
import math
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import carlib as C

OUT = r"D:\gametree\01-合成\ui-concepts\scheme-v2-cars.png"

LINEUP = [
    ('tri', 1, 0.95),
    ('van', 2, 1.20),
    ('pickup', 4, 1.48),
    ('buggy', 5, 1.72),
    ('beetle', 9, 2.00),
    ('jeep', 11, 2.30),
    ('gt', 13, 2.62),
    ('super', 15, 2.95),
    ('hyper', 17, 3.28),
    ('legend', 20, 3.62),
]


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = 1800
    sc.render.resolution_y = 900
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.film_transparent = False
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
    bg.inputs[0].default_value = (*C.lin('#F4EDDD'), 1)
    bg.inputs[1].default_value = 0.26

    # floor
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    floor = bpy.context.object
    floor.name = "floor"
    floor.data.materials.append(C.toon_mat('#EFE6D2', rim=0.0))
    floor.is_shadow_catcher = False

    # key light
    sun = bpy.data.lights.new("key", 'SUN')
    sun.energy = 1.9
    sun.angle = math.radians(6)
    sun.color = (1.0, 0.96, 0.88)
    so = bpy.data.objects.new("key", sun)
    bpy.context.collection.objects.link(so)
    so.rotation_euler = (math.radians(42), 0, math.radians(-28))

    fill = bpy.data.lights.new("fill", 'SUN')
    fill.energy = 0.12
    fill.angle = math.radians(30)
    fill.color = (0.78, 0.86, 1.0)
    fo = bpy.data.objects.new("fill", fill)
    bpy.context.collection.objects.link(fo)
    fo.rotation_euler = (math.radians(62), 0, math.radians(150))

    return sc


def main():
    sc = setup()

    # lay out cars, nose to -Y, ascending left -> right
    total = 0
    widths = []
    for style, tier, L in LINEUP:
        w = C.WIDTHS[style] * L
        widths.append(w)
        total += w
    gap = 0.34
    total += gap * (len(LINEUP) - 1)
    x = -total / 2
    for (style, tier, L), w in zip(LINEUP, widths):
        cx = x + w / 2
        root = C.build_car(style, tier, L, prefix=f"c{tier}_{style}", tails=False)
        C.place_car(root, cx, 0.0, 0.0, 0.0)
        x += w + gap

    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 13.8
    cam.location = (8.0, -16.5, 12.0)
    target = (0, 0, 0.75)
    from mathutils import Vector
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam

    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print("DONE", OUT)


main()
