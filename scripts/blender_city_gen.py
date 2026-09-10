# KIYI 2.1 - Blender MCP Procedural City & World Asset Generator
# Technical Artist & Level Designer Pipeline Script
# Compatible with Blender 4.x / 5.x and Blender MCP execution
# Generates: Modular Roads, City Buildings, Props, Atlas UVs, Collision Bounds, and GLTF/GLB export.

import sys
import os
import json
import math
from pathlib import Path

try:
    import bpy
    import bmesh
except ImportError:
    print("ERROR: This script must be run inside Blender.")
    sys.exit(1)

# --- 1. TECHNICAL ARTIST COLOR PALETTE & ATLAS SPECS ---
PALETTE = {
    'asphalt': (0.13, 0.16, 0.19),
    'road_marking_yellow': (1.0, 0.62, 0.12),
    'road_marking_white': (0.90, 0.93, 0.95),
    'concrete_curb': (0.75, 0.72, 0.66),
    'sidewalk': (0.26, 0.30, 0.34),
    'glass_cool': (0.16, 0.24, 0.30),
    'glass_warm_lit': (0.98, 0.88, 0.52),
    'concrete_facade_light': (0.25, 0.29, 0.34),
    'concrete_facade_warm': (0.34, 0.30, 0.26),
    'concrete_facade_dark': (0.12, 0.14, 0.18),
    'steel_trim': (0.22, 0.26, 0.30),
    'roof_gravel': (0.15, 0.18, 0.22),
    'lamp_metal': (0.20, 0.24, 0.28),
    'lamp_emission': (1.0, 0.92, 0.65),
    'barrier_concrete': (0.68, 0.65, 0.59),
    'barrier_reflector': (1.0, 0.55, 0.05),
    'railing_metal': (0.45, 0.55, 0.56),
    'neon_orange': (1.0, 0.58, 0.10),
    'neon_cyan': (0.15, 0.92, 1.0),
    'roof_antenna_red': (1.0, 0.12, 0.08)
}

PALETTE_KEYS = list(PALETTE.keys())

def get_color_uv(color_name):
    idx = PALETTE_KEYS.index(color_name) if color_name in PALETTE_KEYS else 0
    col = idx % 8
    row = idx // 8
    u = (col + 0.5) / 8.0
    v = (row + 0.5) / 2.0
    return (u, v)

def create_quad(bm, v1, v2, v3, v4, color_name, color_layer, uv_layer):
    f = bm.faces.new((v1, v2, v3, v4))
    rgb = PALETTE.get(color_name, (0.5, 0.5, 0.5))
    uv = get_color_uv(color_name)
    for loop in f.loops:
        loop[color_layer] = (*rgb, 1.0)
        loop[uv_layer].uv = uv
    return f

def create_tri(bm, v1, v2, v3, color_name, color_layer, uv_layer):
    f = bm.faces.new((v1, v2, v3))
    rgb = PALETTE.get(color_name, (0.5, 0.5, 0.5))
    uv = get_color_uv(color_name)
    for loop in f.loops:
        loop[color_layer] = (*rgb, 1.0)
        loop[uv_layer].uv = uv
    return f

def create_box(bm, x, y, z, w, h, d, color_name, color_layer, uv_layer):
    hw, hh, hd = w / 2.0, h / 2.0, d / 2.0
    v = [
        bm.verts.new((x - hw, y - hd, z - hh)),
        bm.verts.new((x + hw, y - hd, z - hh)),
        bm.verts.new((x + hw, y + hd, z - hh)),
        bm.verts.new((x - hw, y + hd, z - hh)),
        bm.verts.new((x - hw, y - hd, z + hh)),
        bm.verts.new((x + hw, y - hd, z + hh)),
        bm.verts.new((x + hw, y + hd, z + hh)),
        bm.verts.new((x - hw, y + hd, z + hh))
    ]
    create_quad(bm, v[0], v[1], v[2], v[3], color_name, color_layer, uv_layer)
    create_quad(bm, v[7], v[6], v[5], v[4], color_name, color_layer, uv_layer)
    create_quad(bm, v[0], v[4], v[5], v[1], color_name, color_layer, uv_layer)
    create_quad(bm, v[2], v[6], v[7], v[3], color_name, color_layer, uv_layer)
    create_quad(bm, v[3], v[7], v[4], v[0], color_name, color_layer, uv_layer)
    create_quad(bm, v[1], v[5], v[6], v[2], color_name, color_layer, uv_layer)

def build_road_straight(bm, color_layer, uv_layer, width=24.0, length=40.0):
    hw = width / 2.0
    hl = length / 2.0
    curb_w = 0.5
    sidewalk_w = 2.0
    asphalt_w = hw - curb_w - sidewalk_w
    v1 = bm.verts.new((-asphalt_w, -hl, 0.02))
    v2 = bm.verts.new(( asphalt_w, -hl, 0.02))
    v3 = bm.verts.new(( asphalt_w,  hl, 0.02))
    v4 = bm.verts.new((-asphalt_w,  hl, 0.02))
    create_quad(bm, v1, v2, v3, v4, 'asphalt', color_layer, uv_layer)
    for seg_y in [-15, -5, 5, 15]:
        c1 = bm.verts.new((-0.15, seg_y - 2.5, 0.025))
        c2 = bm.verts.new(( 0.15, seg_y - 2.5, 0.025))
        c3 = bm.verts.new(( 0.15, seg_y + 2.5, 0.025))
        c4 = bm.verts.new((-0.15, seg_y + 2.5, 0.025))
        create_quad(bm, c1, c2, c3, c4, 'road_marking_yellow', color_layer, uv_layer)
    for sx in [-asphalt_w + 0.8, asphalt_w - 0.8]:
        w1 = bm.verts.new((sx - 0.1, -hl, 0.024))
        w2 = bm.verts.new((sx + 0.1, -hl, 0.024))
        w3 = bm.verts.new((sx + 0.1,  hl, 0.024))
        w4 = bm.verts.new((sx - 0.1,  hl, 0.024))
        create_quad(bm, w1, w2, w3, w4, 'road_marking_white', color_layer, uv_layer)
    for sign in [-1, 1]:
        cx = sign * (asphalt_w + curb_w / 2.0)
        create_box(bm, cx, 0.0, 0.08, curb_w, 0.14, length, 'concrete_curb', color_layer, uv_layer)
        sw_x = sign * (asphalt_w + curb_w + sidewalk_w / 2.0)
        create_box(bm, sw_x, 0.0, 0.09, sidewalk_w, 0.16, length, 'sidewalk', color_layer, uv_layer)

def build_road_intersection(bm, color_layer, uv_layer, width=24.0):
    hw = width / 2.0
    v1 = bm.verts.new((-hw, -hw, 0.02))
    v2 = bm.verts.new(( hw, -hw, 0.02))
    v3 = bm.verts.new(( hw,  hw, 0.02))
    v4 = bm.verts.new((-hw,  hw, 0.02))
    create_quad(bm, v1, v2, v3, v4, 'asphalt', color_layer, uv_layer)
    for rot in [0, 90, 180, 270]:
        rad = math.radians(rot)
        cos_r = math.cos(rad)
        sin_r = math.sin(rad)
        for offset in range(-8, 9, 2):
            lx, ly = offset, hw - 2.0
            gx = lx * cos_r - ly * sin_r
            gy = lx * sin_r + ly * cos_r
            create_box(bm, gx, gy, 0.025, 0.8, 0.01, 2.2, 'road_marking_white', color_layer, uv_layer)

def build_road_ramp(bm, color_layer, uv_layer, width=24.0, length=25.0, height=3.4):
    hw = width / 2.0
    hl = length / 2.0
    v1 = bm.verts.new((-hw, -hl, 0.02))
    v2 = bm.verts.new(( hw, -hl, 0.02))
    v3 = bm.verts.new(( hw,  hl, height))
    v4 = bm.verts.new((-hw,  hl, height))
    create_quad(bm, v1, v2, v3, v4, 'asphalt', color_layer, uv_layer)
    create_tri(bm, v1, v4, bm.verts.new((-hw, hl, 0.0)), 'concrete_curb', color_layer, uv_layer)
    create_tri(bm, v2, bm.verts.new(( hw, hl, 0.0)), v3, 'concrete_curb', color_layer, uv_layer)

def build_commercial_high(bm, color_layer, uv_layer, w=20.0, d=20.0, h=55.0):
    create_box(bm, 0, 0, 4.0, w + 1.2, 8.0, d + 1.2, 'concrete_facade_dark', color_layer, uv_layer)
    create_box(bm, 0, 0, h / 2.0, w, h, d, 'concrete_facade_light', color_layer, uv_layer)
    floors = int(h // 4.0)
    for floor in range(2, floors):
        fz = floor * 4.0
        col = 'glass_warm_lit' if floor % 3 == 0 else 'glass_cool'
        create_box(bm, 0, d / 2.0 + 0.05, fz, w - 2.0, 1.4, 0.1, col, color_layer, uv_layer)
        create_box(bm, 0, -d / 2.0 - 0.05, fz, w - 2.0, 1.4, 0.1, col, color_layer, uv_layer)
    create_box(bm, 0, 0, h + 2.5, w * 0.45, 5.0, d * 0.45, 'steel_trim', color_layer, uv_layer)
    # Rooftop antenna mast and glowing red beacon
    create_box(bm, 0, 0, h + 6.0, 0.35, 4.0, 0.35, 'steel_trim', color_layer, uv_layer)
    create_box(bm, 0, 0, h + 8.2, 0.6, 0.6, 0.6, 'roof_antenna_red', color_layer, uv_layer)
    # Neon corporate logo banner
    create_box(bm, 0, d / 2.0 + 0.08, h - 2.0, w * 0.5, 1.2, 0.12, 'neon_cyan', color_layer, uv_layer)
    create_box(bm, 0, -d / 2.0 - 0.08, h - 2.0, w * 0.5, 1.2, 0.12, 'neon_cyan', color_layer, uv_layer)

def build_residential_mid(bm, color_layer, uv_layer, w=16.0, d=16.0, h=24.0):
    create_box(bm, 0, 0, h / 2.0, w, h, d, 'concrete_facade_warm', color_layer, uv_layer)
    create_box(bm, 0, 0, h + 0.4, w + 0.6, 0.8, d + 0.6, 'steel_trim', color_layer, uv_layer)
    floors = int(h // 3.5)
    for floor in range(1, floors):
        fz = floor * 3.5 + 1.2
        for wx in [-4.0, 4.0]:
            create_box(bm, wx, d / 2.0 + 0.04, fz, 2.2, 1.6, 0.08, 'glass_warm_lit', color_layer, uv_layer)
            create_box(bm, wx, -d / 2.0 - 0.04, fz, 2.2, 1.6, 0.08, 'glass_warm_lit', color_layer, uv_layer)

def build_industrial_warehouse(bm, color_layer, uv_layer, w=28.0, d=18.0, h=10.0):
    create_box(bm, 0, 0, h / 2.0, w, h, d, 'steel_trim', color_layer, uv_layer)
    for bx in [-7.0, 7.0]:
        create_box(bm, bx, d / 2.0 + 0.05, 2.5, 4.5, 5.0, 0.1, 'concrete_facade_dark', color_layer, uv_layer)
    v1 = bm.verts.new((-w/2, -d/2, h))
    v2 = bm.verts.new(( w/2, -d/2, h))
    v3 = bm.verts.new(( w/2,  d/2, h))
    v4 = bm.verts.new((-w/2,  d/2, h))
    ridge1 = bm.verts.new((-w/2, 0, h + 2.5))
    ridge2 = bm.verts.new(( w/2, 0, h + 2.5))
    create_quad(bm, v1, v2, ridge2, ridge1, 'roof_gravel', color_layer, uv_layer)
    create_quad(bm, ridge1, ridge2, v3, v4, 'roof_gravel', color_layer, uv_layer)
    create_tri(bm, v1, ridge1, v4, 'steel_trim', color_layer, uv_layer)
    create_tri(bm, v2, v3, ridge2, 'steel_trim', color_layer, uv_layer)

def build_street_light(bm, color_layer, uv_layer, h=6.5, arm=2.2):
    create_box(bm, 0, 0, h / 2.0, 0.18, h, 0.18, 'lamp_metal', color_layer, uv_layer)
    create_box(bm, arm / 2.0, 0, h - 0.1, arm, 0.14, 0.14, 'lamp_metal', color_layer, uv_layer)
    create_box(bm, arm, 0, h - 0.25, 0.8, 0.2, 0.4, 'lamp_metal', color_layer, uv_layer)
    v1 = bm.verts.new((arm - 0.35, -0.15, h - 0.36))
    v2 = bm.verts.new((arm + 0.35, -0.15, h - 0.36))
    v3 = bm.verts.new((arm + 0.35,  0.15, h - 0.36))
    v4 = bm.verts.new((arm - 0.35,  0.15, h - 0.36))
    create_quad(bm, v1, v2, v3, v4, 'lamp_emission', color_layer, uv_layer)

def build_concrete_barrier(bm, color_layer, uv_layer, length=4.0, h=0.82):
    hl = length / 2.0
    create_box(bm, 0, 0, 0.15, 0.65, 0.3, length, 'barrier_concrete', color_layer, uv_layer)
    create_box(bm, 0, 0, 0.55, 0.32, 0.55, length, 'barrier_concrete', color_layer, uv_layer)
    for ly in [-hl + 0.2, hl - 0.2]:
        create_box(bm, 0.17, ly, 0.6, 0.04, 0.15, 0.15, 'barrier_reflector', color_layer, uv_layer)
        create_box(bm, -0.17, ly, 0.6, 0.04, 0.15, 0.15, 'barrier_reflector', color_layer, uv_layer)

def build_harbor_railing(bm, color_layer, uv_layer, length=4.0, h=1.0):
    hl = length / 2.0
    for py in [-hl, 0, hl]:
        create_box(bm, 0, py, h / 2.0, 0.1, h, 0.1, 'railing_metal', color_layer, uv_layer)
    for rz in [h * 0.5, h]:
        create_box(bm, 0, 0, rz, 0.08, 0.08, length, 'railing_metal', color_layer, uv_layer)

ASSET_SPECS = [
    {'id': 'SM_Road_Straight', 'category': 'road', 'builder': build_road_straight, 'pos': (0, 0, 0)},
    {'id': 'SM_Road_Intersection', 'category': 'road', 'builder': build_road_intersection, 'pos': (30, 0, 0)},
    {'id': 'SM_Road_Ramp', 'category': 'road', 'builder': build_road_ramp, 'pos': (60, 0, 0)},
    {'id': 'SM_Bldg_Commercial_High', 'category': 'building', 'builder': build_commercial_high, 'pos': (-30, 0, 0)},
    {'id': 'SM_Bldg_Residential_Mid', 'category': 'building', 'builder': build_residential_mid, 'pos': (-60, 0, 0)},
    {'id': 'SM_Bldg_Industrial_Warehouse', 'category': 'building', 'builder': build_industrial_warehouse, 'pos': (-90, 0, 0)},
    {'id': 'SM_Prop_StreetLight', 'category': 'prop', 'builder': build_street_light, 'pos': (0, 30, 0)},
    {'id': 'SM_Prop_ConcreteBarrier', 'category': 'prop', 'builder': build_concrete_barrier, 'pos': (10, 30, 0)},
    {'id': 'SM_Prop_HarborRailing', 'category': 'prop', 'builder': build_harbor_railing, 'pos': (20, 30, 0)}
]

def generate_city_kit(output_dir):
    out_path = Path(output_dir).resolve()
    out_path.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    mat = bpy.data.materials.new(name='M_City_Master')
    mat.use_nodes = True
    manifest = {
        'version': '1.0.0',
        'generator': 'KIYI Blender MCP City Pipeline',
        'palette_size': len(PALETTE_KEYS),
        'assets': {},
        'summary': {
            'total_assets': len(ASSET_SPECS),
            'total_triangles': 0,
            'total_vertices': 0,
            'draw_call_target': 1
        }
    }
    created_objects = []
    for spec in ASSET_SPECS:
        asset_id = spec['id']
        mesh = bpy.data.meshes.new(asset_id)
        mesh.materials.append(mat)
        bm = bmesh.new()
        color_layer = bm.loops.layers.color.new('Col')
        uv_layer = bm.loops.layers.uv.new('UVMap')
        spec['builder'](bm, color_layer, uv_layer)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        vert_count = len(mesh.vertices)
        poly_count = len(mesh.polygons)
        tri_count = sum(len(p.vertices) - 2 for p in mesh.polygons)
        xs = [v.co.x for v in mesh.vertices]
        ys = [v.co.y for v in mesh.vertices]
        zs = [v.co.z for v in mesh.vertices]
        bounds = [
            round(min(xs), 3), round(min(ys), 3), round(min(zs), 3),
            round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)
        ]
        dims = [round(bounds[3] - bounds[0], 2), round(bounds[4] - bounds[1], 2), round(bounds[5] - bounds[2], 2)]
        bm.free()
        obj = bpy.data.objects.new(asset_id, mesh)
        obj.location = spec['pos']
        bpy.context.collection.objects.link(obj)
        created_objects.append(obj)
        manifest['assets'][asset_id] = {
            'category': spec['category'],
            'triangles': tri_count,
            'vertices': vert_count,
            'bounds': bounds,
            'dimensions': dims,
            'material': 'M_City_Master'
        }
        manifest['summary']['total_triangles'] += tri_count
        manifest['summary']['total_vertices'] += vert_count
        print(f"Generated {asset_id} | {tri_count} tris | {vert_count} verts")
    manifest_file = out_path / "city_manifest.json"
    manifest_file.write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    glb_file = out_path / "city_kit.glb"
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=str(glb_file),
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_all_vertex_colors=True,
        export_texcoords=True
    )
    print(f"GLB kit exported to {glb_file} ({os.path.getsize(glb_file)} bytes)")
    return manifest

if __name__ == '__main__':
    repo_dir = Path("c:/Users/aslan/Downloads/KIYI-2.1-integration-candidate/KIYI-2.1-candidate")
    out_dir = repo_dir / "dist" / "assets" / "city"
    generate_city_kit(out_dir)
