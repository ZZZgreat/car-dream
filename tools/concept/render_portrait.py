import bpy
import math
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import carlib as C
import scene_lib as S
import render_scenes as R

OUT = r"D:\gametree\01-合成\ui-concepts\scheme-v2-ingame-bg.png"


def main():
    sc = S.reset(780, 1690)
    S.sky_dome('#79C1E8', '#CBE9F4', '#F7E9C8', (-20, 28, 20))
    S.sky_backdrop('#F7E9C8', '#CBE9F4', '#79C1E8')
    S.terrain('#8FBF6A')
    R.lights(sc)
    R.clouds('grass')
    S.road([(3.2, -22.0), (3.0, -10.0), (1.7, -3.6)], width=1.1)

    S.build_board(4, 5, ['#8FBF6A', '#97C674', '#86B764'], plinth='#9C7A52', rim='#D9C39A')

    dirt = C.toon_mat('#C9A97A')
    x, y = S.tile_xy(1, 2, 4, 5)
    S.box("path", x, y, S.BOARD_TOP + 0.004, 0.92, 0.92, 0.012, dirt, bevel=0.03)

    petals = C.toon_mat('#F2E3C6')
    heart = C.toon_mat('#E8B44A')
    for i, (x, y) in enumerate([(-1.3, -1.0), (1.4, 1.7), (-0.5, 1.9), (1.7, -1.8)]):
        S.cyl(f"stem{i}", x, y, S.BOARD_TOP + 0.10, 0.012, 0.20, C.toon_mat('#5F8A4A'), verts=6)
        S.sphere(f"petal{i}", x, y, S.BOARD_TOP + 0.23, 0.075, 0.075, 0.03, petals, segments=10, rings=6)
        S.sphere(f"heart{i}", x, y, S.BOARD_TOP + 0.245, 0.028, 0.028, 0.02, heart, segments=8, rings=5)

    S.windmill(-4.6, 3.4, 1.1)
    S.haybale(3.9, 3.0, 0.9)
    S.sheep(4.1, -1.6, 0.9)
    S.fence(-4.0, 4.3, 4.0, 4.3, 0.85, '#B08A5E', 8)
    S.roundtree(-5.0, -2.4, 0.95, '#6FA85E')
    S.roundtree(4.9, 4.0, 0.85, '#7FB06A')

    S.hill(-17, 32, 16, 6, 2.3, '#9CC0A4')
    S.hill(-1, 36, 19, 7, 2.8, '#8FB09A')
    S.hill(16, 31, 14, 6, 2.2, '#9CC0A4')

    S.add_cars(4, 5, [(0, 1), (2, 1), (0, 3), (2, 3), (1, 0), (1, 4)],
               [3, 6, 8, 10, 12, 14])

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 30
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (1.4, -13.2, 7.0)
    S.look_at(cam, (0, 2.4, 0))
    sc.camera = cam

    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print("DONE", OUT)


main()
