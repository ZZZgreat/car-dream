"""Export the 20 tier cars from carlib to GLB.

Run with:
  blender.exe -b --factory-startup --python tools/export/export_cars.py

Each car is built at length 1.0, nose towards -Y, wheels on z=0, then joined
into a single mesh before export. Materials stay as Principled BSDF with the
palette colour baked into baseColor so the runtime can convert them back to
vertex colours + MeshToonMaterial.
"""

import os
import sys

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'concept'))

import carlib as C

OUT_DIR = os.path.join(ROOT, 'code', 'assets', 'cars')

_MATS = {}


def plain_mat(color_hex):
    if color_hex in _MATS:
        return _MATS[color_hex]
    m = bpy.data.materials.new('col_' + color_hex.lstrip('#'))
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    c = C.lin(color_hex)
    bsdf.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1.0)
    bsdf.inputs['Roughness'].default_value = 0.58
    bsdf.inputs['Metallic'].default_value = 0.0
    _MATS[color_hex] = m
    return m


def patched_toon(color_hex, rim_hex='#BFE3FF', rim=0.0, name=None):
    return plain_mat(color_hex)


def patched_glow(color_hex, strength=2.0):
    return plain_mat(color_hex)


def patched_flat(color_hex, alpha=1.0):
    return plain_mat(color_hex)


C.toon_mat = patched_toon
C.glow_mat = patched_glow
C.flat_mat = patched_flat


def export_tier(tier):
    _MATS.clear()
    C._MAT_CACHE.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)

    prefix = 't%02d' % tier
    C.build_car(C.STYLES[tier], tier, 1.0, prefix=prefix)

    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(prefix + '_')]
    if not meshes:
        raise RuntimeError('no meshes built for tier %s' % tier)

    bpy.ops.object.select_all(action='DESELECT')
    for ob in meshes:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()

    car = bpy.context.object
    car.name = 'car_t%02d' % tier
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    path = os.path.join(OUT_DIR, 'car_t%02d.glb' % tier)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_materials='EXPORT',
        export_normals=True,
    )
    print('EXPORTED', path)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for tier in range(1, 21):
        export_tier(tier)
    print('ALL CARS DONE')


if __name__ == '__main__':
    main()
