# KIYI 2.1 - Blender MCP Procedural Vehicle & Tuning Parts Generator
# Technical Artist, Blender Addon Engineer & Rapid Prototyper Pipeline Script
# Compatible with Blender 4.x / 5.x and Blender MCP execution
# Generates: 3 Vehicle Class Bodies, 4-Tier Modular Tuning Parts (Spoilers, Bumpers, Wheels),
# Socket Mount Metadata, Vertex Colors, and GLB/Manifest export.

import sys
import os
import json
import math
from pathlib import Path

try:
    import bpy
    import bmesh
except ImportError:
    print('ERROR: This script must be run inside Blender.')
    sys.exit(1)

# --- COLOR PALETTE & VERTEX ATTRIBUTES ---
PALETTE = {
    'body_primary': (0.94, 0.47, 0.29),
    'body_dark': (0.07, 0.15, 0.19),
    'body_glass': (0.15, 0.29, 0.33),
    'carbon_fiber': (0.11, 0.13, 0.14),
    'chrome_trim': (0.75, 0.82, 0.84),
    'brake_caliper': (0.95, 0.25, 0.20),
    'tire_rubber': (0.10, 0.15, 0.17),
    'rim_alloy': (0.72, 0.78, 0.80),
    'rim_gold': (0.84, 0.74, 0.50),
    'strut_metal': (0.45, 0.52, 0.55),
    'taillight_red': (0.90, 0.18, 0.15),
    'headlight_xenon': (0.85, 0.98, 1.0)
}

PALETTE_KEYS = list(PALETTE.keys())

def get_color_uv(color_name):
    idx = PALETTE_KEYS.index(color_name) if color_name in PALETTE_KEYS else 0
    col = idx % 4
    row = idx // 4
    u = (col + 0.5) / 4.0
    v = (row + 0.5) / 3.0
    return (u, v)

def create_quad(bm, v1, v2, v3, v4, color_name, color_layer, uv_layer):
    f = bm.faces.new((v1, v2, v3, v4))
    f.smooth = False
    rgba = (*PALETTE.get(color_name, (0.5, 0.5, 0.5)), 1.0)
    uv = get_color_uv(color_name)
    for loop in f.loops:
        loop[color_layer] = rgba
        loop[uv_layer].uv = uv
    return f

def create_tri(bm, v1, v2, v3, color_name, color_layer, uv_layer):
    f = bm.faces.new((v1, v2, v3))
    f.smooth = False
    rgba = (*PALETTE.get(color_name, (0.5, 0.5, 0.5)), 1.0)
    uv = get_color_uv(color_name)
    for loop in f.loops:
        loop[color_layer] = rgba
        loop[uv_layer].uv = uv
    return f

def create_box(bm, x, y, z, w, h, d, color_name, color_layer, uv_layer):
    hx, hy, hz = w / 2.0, h / 2.0, d / 2.0
    v = [
        bm.verts.new((x - hx, y - hy, z - hz)),
        bm.verts.new((x + hx, y - hy, z - hz)),
        bm.verts.new((x + hx, y + hy, z - hz)),
        bm.verts.new((x - hx, y + hy, z - hz)),
        bm.verts.new((x - hx, y - hy, z + hz)),
        bm.verts.new((x + hx, y - hy, z + hz)),
        bm.verts.new((x + hx, y + hy, z + hz)),
        bm.verts.new((x - hx, y + hy, z + hz)),
    ]
    create_quad(bm, v[0], v[1], v[2], v[3], color_name, color_layer, uv_layer)
    create_quad(bm, v[5], v[4], v[7], v[6], color_name, color_layer, uv_layer)
    create_quad(bm, v[4], v[0], v[3], v[7], color_name, color_layer, uv_layer)
    create_quad(bm, v[1], v[5], v[6], v[2], color_name, color_layer, uv_layer)
    create_quad(bm, v[3], v[2], v[6], v[7], color_name, color_layer, uv_layer)
    create_quad(bm, v[4], v[5], v[1], v[0], color_name, color_layer, uv_layer)

def init_mesh(name):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    color_layer = bm.loops.layers.color.new('Col')
    uv_layer = bm.loops.layers.uv.new('UVMap')
    return obj, mesh, bm, color_layer, uv_layer

def finalize_mesh(obj, mesh, bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)

# -------------------------------------------------------------
# 1. VEHICLE BODIES (3 CLASSES)
# -------------------------------------------------------------
def build_veh_coupe():
    obj, mesh, bm, col, uv = init_mesh('SM_Veh_Coupe_Body')
    # Fastback Tuner silhouette (length: 4.45m, width: 2.02m, roof: 1.46m)
    create_box(bm, 0, 0.45, 0, 1.95, 0.35, 4.45, 'body_primary', col, uv)
    create_box(bm, 0, 1.05, 0.15, 1.60, 0.55, 2.20, 'body_glass', col, uv)
    create_box(bm, 0, 0.85, 1.45, 1.65, 0.35, 1.10, 'body_dark', col, uv)
    create_box(bm, 0, 0.55, -1.55, 1.80, 0.25, 1.30, 'body_primary', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 0.98, 0.25, 0, 0.12, 0.18, 2.80, 'carbon_fiber', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_veh_muscle():
    obj, mesh, bm, col, uv = init_mesh('SM_Veh_Muscle_Body')
    # Muscle silhouette (length: 4.95m, width: 2.20m, roof: 1.29m)
    create_box(bm, 0, 0.48, 0, 2.12, 0.38, 4.95, 'body_primary', col, uv)
    create_box(bm, 0, 0.65, -1.35, 1.95, 0.25, 2.10, 'body_primary', col, uv)
    create_box(bm, 0, 0.88, -1.25, 0.55, 0.22, 0.70, 'chrome_trim', col, uv)
    create_box(bm, 0, 1.02, 0.35, 1.75, 0.45, 2.05, 'body_glass', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 1.06, 0.55, 1.40, 0.22, 0.35, 1.80, 'body_dark', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_veh_hyper():
    obj, mesh, bm, col, uv = init_mesh('SM_Veh_Hyper_Body')
    # Hypercar wedge silhouette (length: 4.08m, width: 2.06m, roof: 1.18m)
    create_box(bm, 0, 0.36, 0, 2.02, 0.28, 4.08, 'body_primary', col, uv)
    create_box(bm, 0, 0.82, 0.05, 1.42, 0.48, 1.90, 'body_glass', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 0.98, 0.46, 0.35, 0.24, 0.32, 1.45, 'carbon_fiber', col, uv)
    create_box(bm, 0, 0.25, 1.85, 1.85, 0.20, 0.45, 'carbon_fiber', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

# -------------------------------------------------------------
# 2. MODULAR TUNING PARTS (SPOILERS, BUMPERS, WHEELS)
# -------------------------------------------------------------
def build_spoiler_t1():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Spoiler_T1')
    # T1: Ducktail lip spoiler
    create_box(bm, 0, 0.06, 0, 1.65, 0.10, 0.24, 'carbon_fiber', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_spoiler_t2():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Spoiler_T2')
    # T2: Mid-mount GT wing with dual stanchions
    for s in [-1, 1]:
        create_box(bm, s * 0.48, 0.20, 0, 0.06, 0.38, 0.14, 'strut_metal', col, uv)
    create_box(bm, 0, 0.40, 0, 1.82, 0.05, 0.38, 'carbon_fiber', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 0.92, 0.41, 0, 0.04, 0.16, 0.42, 'body_dark', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_spoiler_t3():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Spoiler_T3')
    # T3: Outlaw chassis-mounted high-downforce wing
    for s in [-1, 1]:
        create_box(bm, s * 0.55, 0.32, 0.05, 0.08, 0.62, 0.18, 'strut_metal', col, uv)
    create_box(bm, 0, 0.64, 0, 2.05, 0.06, 0.48, 'carbon_fiber', col, uv)
    create_box(bm, 0, 0.69, 0.20, 2.05, 0.04, 0.06, 'body_primary', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 1.04, 0.65, 0, 0.05, 0.28, 0.56, 'carbon_fiber', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_bumper_t1():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Bumper_T1')
    # T1: Street chin lip splitter + rear fins
    create_box(bm, 0, -0.05, -1.0, 1.88, 0.06, 0.42, 'carbon_fiber', col, uv)
    create_box(bm, 0, 0.05, 1.0, 1.82, 0.12, 0.35, 'body_dark', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_bumper_t2():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Bumper_T2')
    # T2: Track-attack wide air-dam & side canards
    create_box(bm, 0, -0.04, -1.05, 1.98, 0.12, 0.48, 'carbon_fiber', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 1.02, 0.08, -1.0, 0.12, 0.18, 0.25, 'carbon_fiber', col, uv)
    create_box(bm, 0, 0.08, 1.05, 1.92, 0.20, 0.40, 'carbon_fiber', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_bumper_t3():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Bumper_T3')
    # T3: Outlaw carbon-kevlar splitter with support struts
    create_box(bm, 0, -0.06, -1.15, 2.10, 0.08, 0.58, 'carbon_fiber', col, uv)
    for s in [-1, 1]:
        create_box(bm, s * 0.45, 0.12, -1.05, 0.03, 0.25, 0.03, 'chrome_trim', col, uv)
        create_box(bm, s * 1.06, 0.14, -1.08, 0.16, 0.24, 0.32, 'carbon_fiber', col, uv)
    create_box(bm, 0, 0.10, 1.15, 2.05, 0.25, 0.48, 'carbon_fiber', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_wheel_t1():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Wheel_T1')
    # T1: 8-spoke lightweight tuner alloy
    create_box(bm, 0, 0, 0, 0.28, 0.78, 0.78, 'tire_rubber', col, uv)
    create_box(bm, 0.06, 0, 0, 0.18, 0.58, 0.58, 'rim_alloy', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_wheel_t2():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Wheel_T2')
    # T2: Deep-dish staggered drift rim
    create_box(bm, 0, 0, 0, 0.32, 0.82, 0.82, 'tire_rubber', col, uv)
    create_box(bm, 0.08, 0, 0, 0.16, 0.62, 0.62, 'rim_gold', col, uv)
    create_box(bm, 0.02, 0, 0, 0.08, 0.25, 0.25, 'chrome_trim', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

def build_wheel_t3():
    obj, mesh, bm, col, uv = init_mesh('SM_Part_Wheel_T3')
    # T3: Aero-disc carbon centerlock rim
    create_box(bm, 0, 0, 0, 0.34, 0.84, 0.84, 'tire_rubber', col, uv)
    create_box(bm, 0.09, 0, 0, 0.15, 0.66, 0.66, 'carbon_fiber', col, uv)
    create_box(bm, 0.12, 0, 0, 0.04, 0.14, 0.14, 'brake_caliper', col, uv)
    finalize_mesh(obj, mesh, bm)
    return obj

# -------------------------------------------------------------
# 3. MASTER PIPELINE EXECUTION & EXPORT
# -------------------------------------------------------------
def run():
    print('Starting KIYI 2.1 Vehicle & Tuning Pipeline in Blender...')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    mat = bpy.data.materials.new('M_Vehicle_Master')
    mat.use_nodes = True

    generators = [
        ('SM_Veh_Coupe_Body', 'vehicle', build_veh_coupe),
        ('SM_Veh_Muscle_Body', 'vehicle', build_veh_muscle),
        ('SM_Veh_Hyper_Body', 'vehicle', build_veh_hyper),
        ('SM_Part_Spoiler_T1', 'tuning_spoiler', build_spoiler_t1),
        ('SM_Part_Spoiler_T2', 'tuning_spoiler', build_spoiler_t2),
        ('SM_Part_Spoiler_T3', 'tuning_spoiler', build_spoiler_t3),
        ('SM_Part_Bumper_T1', 'tuning_bumper', build_bumper_t1),
        ('SM_Part_Bumper_T2', 'tuning_bumper', build_bumper_t2),
        ('SM_Part_Bumper_T3', 'tuning_bumper', build_bumper_t3),
        ('SM_Part_Wheel_T1', 'tuning_wheel', build_wheel_t1),
        ('SM_Part_Wheel_T2', 'tuning_wheel', build_wheel_t2),
        ('SM_Part_Wheel_T3', 'tuning_wheel', build_wheel_t3),
    ]

    manifest = {
        'version': '1.0.0',
        'generator': 'KIYI Blender MCP Vehicle & Tuning Pipeline',
        'palette_size': len(PALETTE),
        'assets': {},
        'sockets': {
            'SM_Veh_Coupe_Body': {
                'rear_deck': [0.0, 0.95, 2.20],
                'front_bumper': [0.0, 0.35, -2.25],
                'wheel_fl': [-0.98, 0.405, -1.35],
                'wheel_fr': [0.98, 0.405, -1.35],
                'wheel_rl': [-0.98, 0.405, 1.34],
                'wheel_rr': [0.98, 0.405, 1.34]
            },
            'SM_Veh_Muscle_Body': {
                'rear_deck': [0.0, 0.90, 2.45],
                'front_bumper': [0.0, 0.38, -2.48],
                'wheel_fl': [-1.06, 0.415, -1.52],
                'wheel_fr': [1.06, 0.415, -1.52],
                'wheel_rl': [-1.06, 0.415, 1.49],
                'wheel_rr': [1.06, 0.415, 1.49]
            },
            'SM_Veh_Hyper_Body': {
                'rear_deck': [0.0, 1.05, 2.02],
                'front_bumper': [0.0, 0.30, -2.04],
                'wheel_fl': [-1.01, 0.445, -1.26],
                'wheel_fr': [1.01, 0.445, -1.26],
                'wheel_rl': [-1.01, 0.445, 1.25],
                'wheel_rr': [1.01, 0.445, 1.25]
            }
        },
        'summary': {'total_assets': len(generators), 'total_triangles': 0, 'total_vertices': 0}
    }

    all_objs = []
    for name, category, fn in generators:
        obj = fn()
        obj.data.materials.append(mat)
        all_objs.append(obj)

        bbox = [obj.bound_box[0][0], obj.bound_box[0][1], obj.bound_box[0][2],
                obj.bound_box[6][0], obj.bound_box[6][1], obj.bound_box[6][2]]
        dim = [round(obj.dimensions.x, 2), round(obj.dimensions.y, 2), round(obj.dimensions.z, 2)]
        tris = len(obj.data.polygons) * 2
        verts = len(obj.data.vertices)

        manifest['assets'][name] = {
            'category': category,
            'triangles': tris,
            'vertices': verts,
            'bounds': [round(b, 3) for b in bbox],
            'dimensions': dim,
            'material': mat.name
        }
        manifest['summary']['total_triangles'] += tris
        manifest['summary']['total_vertices'] += verts

    # Target output paths
    workspace_root = Path('c:/Users/aslan/Downloads/KIYI-2.1-integration-candidate/KIYI-2.1-candidate')
    out_dir = workspace_root / 'dist' / 'assets' / 'vehicles'
    out_dir.mkdir(parents=True, exist_ok=True)

    glb_out = out_dir / 'vehicle_kit.glb'
    manifest_out = out_dir / 'vehicle_manifest.json'

    # Export manifest
    with open(manifest_out, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)

    # Select all objects for glTF export
    for obj in all_objs:
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(glb_out),
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_format='GLB'
    )

    print(f'SUCCESS: Exported {len(generators)} vehicle assets to {glb_out}')
    total_t = manifest['summary']['total_triangles']
    total_v = manifest['summary']['total_vertices']
    print(f'Total Triangles: {total_t}, Total Vertices: {total_v}')

if __name__ == '__main__':
    run()
