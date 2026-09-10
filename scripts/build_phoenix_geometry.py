import bpy
import struct
import base64
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

# Scale & offset configuration
SCALE = 0.985
X_OFFSET = 0.128  # Wheelbase center

# Decimation configurations to optimize polycount for WebGL
decimate_configs = {
    'Phoenix445_Bottom_UCB_BOTTOM_0': 0.18,
    'Phoenix445_Interior_UCB_Interiors_2_0': 0.25,
    'Phoenix445_Suspension_UCB_BOTTOM_0': 0.25,
    'Phoenix445_Body_Phoenix445_Bodymat_0': 0.55,
    'Phoenix445_Hood_Phoenix445_Bodymat_0': 0.65,
    'Phoenix445_WheelStock_FL_RB1c_Tire_1k_0': 0.35
}

for name, ratio in decimate_configs.items():
    obj = bpy.data.objects.get(name)
    if obj:
        mod = obj.modifiers.new(name='Decimate', type='DECIMATE')
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)

# Categorize objects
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

COLOR_MAP = {
    'PAINT': 0,        # Special dynamic color
    'GLASS': 1,        # [0.12, 0.22, 0.26]
    'CHROME': 2,       # [0.75, 0.80, 0.82]
    'HEADLIGHTS': 3,   # [0.98, 0.95, 0.82]
    'TAILLIGHTS': 4,   # [0.78, 0.14, 0.12]
    'BLINKERS': 5,     # [0.88, 0.52, 0.08]
    'INTERIOR': 6,     # [0.15, 0.17, 0.20]
    'DARK': 7          # [0.09, 0.11, 0.13]
}

# Collect all body triangles
body_triangles = []  # list of (p0, p1, p2, n0, n1, n2, color_id)

for cat, names in OBJ_CATEGORIES.items():
    color_id = COLOR_MAP[cat]
    for name in names:
        obj = bpy.data.objects.get(name)
        if not obj:
            continue
        mesh = obj.to_mesh()
        mesh.calc_loop_triangles()
        world_mat = obj.matrix_world
        
        for tri in mesh.loop_triangles:
            # 3 vertices
            pts = []
            norms = []
            for i in range(3):
                v_idx = tri.vertices[i]
                v_co = world_mat @ mesh.vertices[v_idx].co
                v_norm = (world_mat.to_3x3() @ tri.normal).normalized()
                
                # Transform to KIYI coordinates:
                # X_k = -Y_b * SCALE
                # Y_k = Z_b * SCALE
                # Z_k = -(X_b - X_OFFSET) * SCALE
                xk = -v_co.y * SCALE
                yk = v_co.z * SCALE
                zk = -(v_co.x - X_OFFSET) * SCALE
                
                nxk = -v_norm.y
                nyk = v_norm.z
                nzk = -v_norm.x
                
                pts.append((round(xk, 4), round(yk, 4), round(zk, 4)))
                norms.append((round(nxk, 4), round(nyk, 4), round(nzk, 4)))
            
            body_triangles.append((pts[0], pts[1], pts[2], norms[0], norms[1], norms[2], color_id))
        obj.to_mesh_clear()

print(f"Total extracted body triangles: {len(body_triangles)}")

# Extract Wheel geometry from WheelStock_FL
wheel_obj = bpy.data.objects.get('Phoenix445_WheelStock_FL_RB1c_Tire_1k_0')
caliper_obj = bpy.data.objects.get('Phoenix445_CaliperStock_FL_RB1c_Tire_1k_0')

wheel_triangles = []  # (p0, p1, p2, n0, n1, n2, part_type: 0=rubber, 1=rim/spokes)
if wheel_obj:
    mesh = wheel_obj.to_mesh()
    mesh.calc_loop_triangles()
    # In local coordinates of wheel_obj:
    # Wheel local bounds were X:[-0.319, 0.319], Y:[-0.319, 0.319], Z:[-0.150, 0.153]
    # Local Z is the axle!
    # Radius in X and Y is 0.319.
    # To map to KIYI wheel (axle along X, rolling in Y & Z):
    # x_k = local_z
    # y_k = local_y
    # z_k = local_x
    for tri in mesh.loop_triangles:
        pts = []
        norms = []
        is_rim = False
        for i in range(3):
            v_idx = tri.vertices[i]
            co = mesh.vertices[v_idx].co
            norm = tri.normal
            
            # Map to KIYI wheel coordinates
            xk = co.z
            yk = co.y
            zk = co.x
            
            nxk = norm.z
            nyk = norm.y
            nzk = norm.x
            
            # Distinguish rim/spoke from tire rubber:
            # Rim is inner radius (r < 0.23) or central cap/spokes
            rad = math.hypot(yk, zk)
            if rad < 0.225 or abs(xk) > 0.09:
                is_rim = True
                
            pts.append((round(xk, 4), round(yk, 4), round(zk, 4)))
            norms.append((round(nxk, 4), round(nyk, 4), round(nzk, 4)))
        
        part_type = 1 if is_rim else 0
        wheel_triangles.append((pts[0], pts[1], pts[2], norms[0], norms[1], norms[2], part_type))
    wheel_obj.to_mesh_clear()

print(f"Total extracted wheel triangles: {len(wheel_triangles)}")
