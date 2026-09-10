import bpy
import struct
import base64
import math
import json

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

SCALE = 0.985
X_OFFSET = 0.128

# Decimate configs for crisp low-poly look
decimate_configs = {
    'Phoenix445_Bottom_UCB_BOTTOM_0': 0.15,
    'Phoenix445_Interior_UCB_Interiors_2_0': 0.22,
    'Phoenix445_Suspension_UCB_BOTTOM_0': 0.22,
    'Phoenix445_Body_Phoenix445_Bodymat_0': 0.50,
    'Phoenix445_Hood_Phoenix445_Bodymat_0': 0.60,
    'Phoenix445_WheelStock_FL_RB1c_Tire_1k_0': 0.35
}

for name, ratio in decimate_configs.items():
    obj = bpy.data.objects.get(name)
    if obj:
        mod = obj.modifiers.new(name='Decimate', type='DECIMATE')
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)

OBJ_CATEGORIES = {
    'PAINT': [
        'Phoenix445_Body_Phoenix445_Bodymat_0',
        'Phoenix445_Hood_Phoenix445_Bodymat_0',
        'Phoenix445_Trunkdoor_Phoenix445_Bodymat_0'
    ],
    'GLASS': [
        'Phoenix445_Windshield_UCB_Lights_and_Glass_Transperent_0',
        'Phoenix445_Glass_rear_UCB_Lights_and_Glass_Transperent_0',
        'Phoenix445_Glass_Driver_UCB_Lights_and_Glass_Transperent_0',
        'Phoenix445_Glass_Passenger_UCB_Lights_and_Glass_Transperent_0',
        'Phoenix445_Headlights_glass_UCB_Lights_and_Glass_Transperent_0',
        'Phoenix445_Taillights_Glass_UCB_Lights_and_Glass_Transperent_0',
        'Phoenix445_Headlights_Glass001_UCB_Lights_and_Glass_Transperent_0'
    ],
    'CHROME': [
        'Phoenix445_Bumper_rear_UCB_BOTTOM_0',
        'Phoenix445_Body_Badges_Carbadges_misc_U_0',
        'Phoenix455_np_Numberplates_Misk_U_0'
    ],
    'HEADLIGHTS': [
        'Phoenix445_Headlights_UCB_Lights_and_Glass_0'
    ],
    'TAILLIGHTS': [
        'Phoenix445_Brakelights_UCB_Lights_and_Glass_0',
        'Phoenix445_Reverse_UCB_Lights_and_Glass_0'
    ],
    'BLINKERS': [
        'Phoenix445_Blinkers_UCB_Lights_and_Glass_0'
    ],
    'INTERIOR': [
        'Phoenix445_Interior_UCB_Interiors_2_0',
        'Phoenix445_Steering_Wheel_UCB_Interiors_2_0'
    ],
    'DARK': [
        'Phoenix445_Bottom_UCB_BOTTOM_0',
        'Phoenix445_Suspension_UCB_BOTTOM_0',
        'Phoenix445_Hood_Inner_UCB_BOTTOM_0'
    ]
}

COLOR_IDS = {
    'PAINT': 0,
    'GLASS': 1,
    'CHROME': 2,
    'HEADLIGHTS': 3,
    'TAILLIGHTS': 4,
    'BLINKERS': 5,
    'INTERIOR': 6,
    'DARK': 7
}

unique_verts = []
vert_map = {}
triangles = [] # (v0, v1, v2, color_id)

def get_vert_idx(pt):
    # Quantize to 0.5 mm for index sharing
    k = (round(pt[0], 3), round(pt[1], 3), round(pt[2], 3))
    if k not in vert_map:
        idx = len(unique_verts)
        vert_map[k] = idx
        unique_verts.append(k)
        return idx
    return vert_map[k]

for cat, names in OBJ_CATEGORIES.items():
    cid = COLOR_IDS[cat]
    for name in names:
        obj = bpy.data.objects.get(name)
        if not obj:
            continue
        mesh = obj.to_mesh()
        mesh.calc_loop_triangles()
        mat = obj.matrix_world
        for tri in mesh.loop_triangles:
            idx_list = []
            for i in range(3):
                v_co = mat @ mesh.vertices[tri.vertices[i]].co
                xk = -v_co.y * SCALE
                yk = v_co.z * SCALE
                zk = -(v_co.x - X_OFFSET) * SCALE
                idx = get_vert_idx((xk, yk, zk))
                idx_list.append(idx)
            triangles.append((idx_list[0], idx_list[1], idx_list[2], cid))
        obj.to_mesh_clear()

print(f"Body Unique Verts: {len(unique_verts)}, Triangles: {len(triangles)}")

# Find bounding box
min_x = min(v[0] for v in unique_verts)
max_x = max(v[0] for v in unique_verts)
min_y = min(v[1] for v in unique_verts)
max_y = max(v[1] for v in unique_verts)
min_z = min(v[2] for v in unique_verts)
max_z = max(v[2] for v in unique_verts)

bounds = [min_x, max_x, min_y, max_y, min_z, max_z]
print(f"Body Bounds: X:[{min_x:.3f}, {max_x:.3f}] Y:[{min_y:.3f}, {max_y:.3f}] Z:[{min_z:.3f}, {max_z:.3f}]")

# Quantize unique vertices to 16-bit unsigned ints
# (v - min) / (max - min) * 65535
vert_bytes = bytearray()
for v in unique_verts:
    qx = int(round((v[0] - min_x) / (max_x - min_x) * 65535))
    qy = int(round((v[1] - min_y) / (max_y - min_y) * 65535))
    qz = int(round((v[2] - min_z) / (max_z - min_z) * 65535))
    vert_bytes.extend(struct.pack('<HHH', max(0, min(65535, qx)), max(0, min(65535, qy)), max(0, min(65535, qz))))

# Pack triangles: 3 x uint16 + 1 x uint8 color_id
tri_bytes = bytearray()
for t in triangles:
    tri_bytes.extend(struct.pack('<HHHB', t[0], t[1], t[2], t[3]))

# WHEEL
wheel_obj = bpy.data.objects.get('Phoenix445_WheelStock_FL_RB1c_Tire_1k_0')
wheel_verts = []
wheel_vmap = {}
wheel_tris = [] # (v0, v1, v2, part_type)

def get_wheel_vidx(pt):
    k = (round(pt[0], 3), round(pt[1], 3), round(pt[2], 3))
    if k not in wheel_vmap:
        idx = len(wheel_verts)
        wheel_vmap[k] = idx
        wheel_verts.append(k)
        return idx
    return wheel_vmap[k]

if wheel_obj:
    mesh = wheel_obj.to_mesh()
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        idx_list = []
        is_rim = False
        for i in range(3):
            co = mesh.vertices[tri.vertices[i]].co
            xk = co.z
            yk = co.y
            zk = co.x
            rad = math.hypot(yk, zk)
            if rad < 0.225 or abs(xk) > 0.09:
                is_rim = True
            idx = get_wheel_vidx((xk, yk, zk))
            idx_list.append(idx)
        wheel_tris.append((idx_list[0], idx_list[1], idx_list[2], 1 if is_rim else 0))
    wheel_obj.to_mesh_clear()

print(f"Wheel Unique Verts: {len(wheel_verts)}, Triangles: {len(wheel_tris)}")
w_min_x = min(v[0] for v in wheel_verts)
w_max_x = max(v[0] for v in wheel_verts)
w_min_y = min(v[1] for v in wheel_verts)
w_max_y = max(v[1] for v in wheel_verts)
w_min_z = min(v[2] for v in wheel_verts)
w_max_z = max(v[2] for v in wheel_verts)
wheel_bounds = [w_min_x, w_max_x, w_min_y, w_max_y, w_min_z, w_max_z]

wheel_vert_bytes = bytearray()
for v in wheel_verts:
    qx = int(round((v[0] - w_min_x) / (w_max_x - w_min_x) * 65535))
    qy = int(round((v[1] - w_min_y) / (w_max_y - w_min_y) * 65535))
    qz = int(round((v[2] - w_min_z) / (w_max_z - w_min_z) * 65535))
    wheel_vert_bytes.extend(struct.pack('<HHH', max(0, min(65535, qx)), max(0, min(65535, qy)), max(0, min(65535, qz))))

wheel_tri_bytes = bytearray()
for t in wheel_tris:
    wheel_tri_bytes.extend(struct.pack('<HHHB', t[0], t[1], t[2], t[3]))

# Save manifest and base64 strings
packed_data = {
    'body_bounds': bounds,
    'body_vcount': len(unique_verts),
    'body_tcount': len(triangles),
    'body_verts_b64': base64.b64encode(vert_bytes).decode('ascii'),
    'body_tris_b64': base64.b64encode(tri_bytes).decode('ascii'),
    'wheel_bounds': wheel_bounds,
    'wheel_vcount': len(wheel_verts),
    'wheel_tcount': len(wheel_tris),
    'wheel_verts_b64': base64.b64encode(wheel_vert_bytes).decode('ascii'),
    'wheel_tris_b64': base64.b64encode(wheel_tri_bytes).decode('ascii')
}

with open('scripts/phoenix_geometry.json', 'w', encoding='utf-8') as f:
    json.dump(packed_data, f)

total_b64_len = len(packed_data['body_verts_b64']) + len(packed_data['body_tris_b64']) + len(packed_data['wheel_verts_b64']) + len(packed_data['wheel_tris_b64'])
print(f"Exported phoenix_geometry.json! Total base64 payload size: {total_b64_len} characters ({total_b64_len/1024:.1f} KB)")
