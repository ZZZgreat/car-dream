import bpy
import math
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import carlib as C
import scene_lib as S

OUT_DIR = r"D:\gametree\01-合成\ui-concepts"


def setup_camera(sc, pos=(6.0, -14.5, 5.2), target=(0, 1.6, 0), lens=30):
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = lens
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = pos
    S.look_at(cam, target)
    sc.camera = cam


def lights(sc):
    sun = bpy.data.lights.new("key", 'SUN')
    sun.energy = 2.5
    sun.angle = math.radians(3)
    sun.color = (1.0, 0.96, 0.88)
    so = bpy.data.objects.new("key", sun)
    bpy.context.collection.objects.link(so)
    so.rotation_euler = (math.radians(48), 0, math.radians(-30))

    fill = bpy.data.lights.new("fill", 'SUN')
    fill.energy = 0.22
    fill.angle = math.radians(30)
    fill.color = (0.78, 0.86, 1.0)
    fo = bpy.data.objects.new("fill", fill)
    bpy.context.collection.objects.link(fo)
    fo.rotation_euler = (math.radians(62), 0, math.radians(150))


def clouds(theme):
    mat = C.toon_mat('#FFFFFF', rim=0.25)
    if theme == 'desert':
        mat = C.toon_mat('#FFE8CC', rim=0.15)
    S.cloud(-14, 24, 14, 2.4, "cl1", mat)
    S.cloud(11, 27, 17, 2.9, "cl2", mat)
    S.cloud(0, 30, 22, 3.4, "cl3", mat)


# ---------------------------------------------------------------- themes


def city():
    sc = S.reset(1400, 1000)
    S.sky_dome('#7FB8D8', '#CBE4F0', '#FFE9C8', (-18, 30, 22))
    S.sky_backdrop('#FFE9C8', '#CBE4F0', '#7FB8D8')
    S.terrain('#CFC3AE')
    lights(sc)
    clouds('city')

    # sidewalk slab under the board
    S.box("walk", 0, 0, 0.035, 7.1, 7.1, 0.07, C.toon_mat('#DCD2BF'), bevel=0.06)
    S.road([(2.4, -20.0), (2.6, -11.0), (1.0, -3.9)], width=1.5,
           color='#7A7F88', rut='#6C727C', gap=0.75)

    S.build_board(5, 5, ['#68707C', '#6E7682', '#636B77'], plinth='#8A7A66', rim='#E8DCC4')

    # road markings on the board
    white = C.toon_mat('#F2EEDF')
    for i in range(4):
        S.box(f"cw{i}", -1.75 + i * 0.62, -2.05, S.BOARD_TOP + 0.006, 0.38, 0.86, 0.012, white, bevel=0.006)
    for i in range(3):
        S.box(f"dash{i}", 1.4, -1.3 + i * 0.95, S.BOARD_TOP + 0.006, 0.10, 0.42, 0.012, white, bevel=0.005)

    # street furniture
    S.street_lamp(-3.45, -2.7, 1.0)
    S.street_lamp(3.5, 2.9, 0.9)
    S.traffic_light(-3.3, 1.4, 0.95)
    S.roundtree(-4.5, 3.6, 1.0, '#6FA85E')
    S.roundtree(4.7, -3.2, 0.85, '#7FB06A')

    # skyline
    S.building(-9.2, 27.5, 3.2, 3.2, 5.2, '#E3D3BE', '#C06A5A')
    S.building(-4.8, 30.0, 3.6, 3.4, 6.6, '#D9C6AE', '#B9665A')
    S.building(-0.2, 28.5, 3.4, 3.4, 4.8, '#EFE3CE', '#7E9A8A')
    S.building(4.4, 30.8, 4.0, 3.4, 7.2, '#D6C8B6', '#C08A5A')
    S.building(9.0, 27.8, 3.4, 3.2, 5.8, '#E6D8C4', '#B9665A')

    S.add_cars(5, 5, [(1, 1), (3, 1), (0, 2), (2, 2), (4, 2), (1, 3), (3, 3)],
               [2, 4, 6, 8, 10, 12, 14])
    setup_camera(sc)
    sc.render.filepath = os.path.join(OUT_DIR, "scheme-v2-scene-city.png")
    bpy.ops.render.render(write_still=True)


def grass():
    sc = S.reset(1400, 1000)
    S.sky_dome('#79C1E8', '#CBE9F4', '#F7E9C8', (-20, 28, 20))
    S.sky_backdrop('#F7E9C8', '#CBE9F4', '#79C1E8')
    S.terrain('#8FBF6A')
    lights(sc)
    clouds('grass')
    S.road([(3.4, -20.0), (3.0, -11.0), (1.7, -3.6)])
    S.build_board(5, 5, ['#8FBF6A', '#97C674', '#86B764'], plinth='#9C7A52', rim='#D9C39A')

    # dirt path across two tiles
    dirt = C.toon_mat('#C9A97A')
    S.box("path1", S.tile_xy(1, 2, 5, 5)[0], S.tile_xy(1, 2, 5, 5)[1], S.BOARD_TOP + 0.004, 0.92, 0.92, 0.012, dirt, bevel=0.03)

    # flowers
    petals = C.toon_mat('#F2E3C6')
    heart = C.toon_mat('#E8B44A')
    for i, (x, y) in enumerate([(-2.0, -1.0), (0.4, 1.9), (2.2, -1.9), (-0.6, -1.6), (2.6, 1.2)]):
        S.cyl(f"stem{i}", x, y, S.BOARD_TOP + 0.10, 0.012, 0.20, C.toon_mat('#5F8A4A'), verts=6)
        S.sphere(f"petal{i}", x, y, S.BOARD_TOP + 0.23, 0.075, 0.075, 0.03, petals, segments=10, rings=6)
        S.sphere(f"heart{i}", x, y, S.BOARD_TOP + 0.245, 0.028, 0.028, 0.02, heart, segments=8, rings=5)

    S.windmill(-4.9, 3.6, 1.35)
    S.haybale(4.2, 3.0, 1.0)
    S.sheep(4.6, -1.2, 1.0)
    S.sheep(5.3, -0.2, 0.85)
    S.fence(-4.4, 4.5, 4.4, 4.5, 0.9, '#B08A5E', 9)
    S.roundtree(-4.6, -2.6, 1.05, '#6FA85E')
    S.roundtree(4.8, 4.2, 0.9, '#7FB06A')
    S.roundtree(-5.0, 1.2, 0.75, '#88B96A')

    # rolling hills
    S.hill(-17, 32, 16, 6, 2.3, '#9CC0A4')
    S.hill(-1, 36, 19, 7, 2.8, '#8FB09A')
    S.hill(16, 31, 14, 6, 2.2, '#9CC0A4')
    S.hill(29, 36, 16, 7, 2.5, '#A8C6AC')

    S.add_cars(5, 5, [(1, 1), (3, 1), (0, 2), (2, 2), (4, 2), (1, 3), (3, 3)],
               [3, 5, 7, 8, 10, 12, 14])
    setup_camera(sc)
    sc.render.filepath = os.path.join(OUT_DIR, "scheme-v2-scene-grass.png")
    bpy.ops.render.render(write_still=True)


def snow():
    sc = S.reset(1400, 1000)
    S.sky_dome('#8FC3E0', '#D6E8F2', '#F6F8FA', (18, 28, 18))
    S.sky_backdrop('#F6F8FA', '#D6E8F2', '#8FC3E0')
    S.terrain('#E8EEF2')
    lights(sc)
    clouds('snow')

    S.build_board(5, 5, ['#EEF3F6', '#E4ECF1', '#F2F6F8'], plinth='#8A7A66', rim='#FFFFFF')

    wood = C.toon_mat('#B08A5E')
    for i in range(4):
        S.box(f"plank{i}", S.tile_xy(2, i + 0.6, 5, 5)[0], S.tile_xy(2, i + 0.6, 5, 5)[1],
              S.BOARD_TOP + 0.004, 0.92, 0.72, 0.014, wood, bevel=0.02)

    # mountains
    S.mountain(-14, 34, 6.4, 11, '#A8C0D0', '#F2F6F8')
    S.mountain(-5, 38, 7.6, 14, '#9FB8C8', '#F6F9FA')
    S.mountain(5.5, 35, 6.0, 10, '#A8C0D0', '#F2F6F8')
    S.mountain(15, 38, 7.0, 12, '#B0C6D4', '#F6F9FA')
    S.mountain(25, 35, 5.4, 9, '#B8CCD8', '#F6F9FA')

    S.road([(2.6, -19.0), (2.4, -10.0), (1.2, -3.8)], width=1.3,
           color='#DCE6EC', rut='#C6D5DE', gap=0.6)

    S.pine(-4.6, -2.6, 1.25, '#4F7D63', snow=True)
    S.pine(4.7, -2.9, 1.05, '#4F7D63', snow=True)
    S.pine(-4.4, 4.1, 1.0, '#58846A', snow=True)
    S.pine(4.9, 4.0, 1.15, '#4F7D63', snow=True)
    S.snowman(3.1, 2.9, 1.0)
    S.lantern(-3.4, 2.6, 1.0)

    # snow drifts
    dr = C.toon_mat('#F6F9FA')
    for i, (x, y, s) in enumerate([(-2.9, 3.6, 0.55), (2.6, -3.6, 0.5), (0.2, 3.8, 0.45)]):
        S.sphere(f"drift{i}", x, y, 0.18, s, s * 0.6, s * 0.35, dr, segments=14, rings=8)

    S.add_cars(5, 5, [(1, 1), (3, 1), (0, 2), (2, 2), (4, 2), (1, 3), (3, 3)],
               [4, 6, 8, 9, 11, 13, 15])
    setup_camera(sc)
    sc.render.filepath = os.path.join(OUT_DIR, "scheme-v2-scene-snow.png")
    bpy.ops.render.render(write_still=True)


def desert():
    sc = S.reset(1400, 1000)
    S.sky_dome('#6F86B8', '#F2B07A', '#FFDFA8', (17, 30, 13), sun_color='#FFF0C0', sun_radius=2.4, sun_strength=2.2)
    S.sky_backdrop('#FFDFA8', '#F2B07A', '#6F86B8')
    S.terrain('#D9B77C')
    lights(sc)
    clouds('desert')
    S.road([(2.7, -19.0), (2.5, -10.0), (0.9, -3.8)], width=1.4,
           color='#8E7C64', rut='#7C6B55', gap=0.7)

    S.build_board(5, 5, ['#E0C08A', '#D8B67E', '#E6C896'], plinth='#A8825A', rim='#F2DCB0')

    # cracked road across the board
    road = C.toon_mat('#6E6A66')
    for i in range(5):
        x, y = S.tile_xy(i, 2, 5, 5)
        S.box(f"road{i}", x, y, S.BOARD_TOP + 0.004, 0.98, 0.92, 0.012, road, bevel=0.02)
        if i % 2 == 0:
            S.box(f"roadline{i}", x, y, S.BOARD_TOP + 0.012, 0.16, 0.62, 0.010,
                  C.toon_mat('#F2EEDF'), bevel=0.004)

    S.cactus(-4.7, 3.2, 1.5)
    S.cactus(4.8, -2.7, 1.25)
    S.cactus(5.4, 3.0, 0.95, "cactus2")
    S.rock(-4.9, -2.6, 0.5, '#C0A27A')
    S.rock(4.3, 3.6, 0.42, '#B89A78')
    S.signpost(4.6, 1.4, 1.0)

    # dunes
    S.hill(-16, 34, 15, 5, 2.2, '#E0BE8A')
    S.hill(0, 38, 17, 6, 2.6, '#D2AE78')
    S.hill(16, 35, 13, 5, 2.0, '#E0BE8A')
    S.hill(29, 38, 13, 5, 2.2, '#D8B67E')

    S.add_cars(5, 5, [(1, 1), (3, 1), (0, 2), (2, 2), (4, 2), (1, 3), (3, 3)],
               [1, 3, 6, 9, 11, 13, 16])
    setup_camera(sc)
    sc.render.filepath = os.path.join(OUT_DIR, "scheme-v2-scene-desert.png")
    bpy.ops.render.render(write_still=True)


THEMES = {'city': city, 'grass': grass, 'snow': snow, 'desert': desert}

if __name__ == "__main__":
    argv = sys.argv
    theme = argv[argv.index('--') + 1] if '--' in argv else 'grass'
    if theme == 'all':
        for name in ('grass', 'city', 'snow', 'desert'):
            THEMES[name]()
            print("DONE", name)
    else:
        THEMES[theme]()
        print("DONE", theme)
