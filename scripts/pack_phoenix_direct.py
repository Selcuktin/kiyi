import bpy, os, sys, math, base64, struct

car_dir = r'c:\Users\aslan\Downloads\KIYI-2.1-integration-candidate\KIYI-2.1-candidate\cars\phoenix_455_71_-_low_poly_model'
gltf = os.path.join(car_dir, 'scene.gltf')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=gltf)

wheel_names = [o.name for o in bpy.data.objects if 'WheelStock' in o.name or 'CaliperStock' in o.name]
body_objs = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in wheel_names]

# Mapping each body object to its material color ID
# 0: PAINT (Body, Hood, Trunk)
# 1: GLASS (Tinted transparent glass)
# 2: CHROME (Bumper rear, Bottom chrome trim, Badges)
# 3: HEADLIGHTS (Warm beam)
# 4: TAILLIGHTS (Red lens)
# 5: BLINKERS (Amber front lights)
# 6: INTERIOR (Cockpit, seats, steering wheel)
# 7: REVERSE (White reverse lights)
# 8: UNDERCARRIAGE (Chassis bottom, suspension, hood inner)
# 9: PLATES (License plate)

def get_body_cid(obj_name, mat_name):
    if 'Bodymat' in mat_name:
        return 0 # PAINT
    elif 'Transperent' in mat_name:
        return 1 # GLASS
    elif 'Badges' in obj_name or 'Bumper_rear' in obj_name:
        return 2 # CHROME
    elif 'Headlights' in obj_name:
        return 3 # HEADLIGHTS
    elif 'Brakelights' in obj_name:
        return 4 # TAILLIGHTS
    elif 'Blinkers' in obj_name:
        return 5 # BLINKERS
    elif 'Reverse' in obj_name:
        return 7 # REVERSE
    elif 'Interiors' in mat_name:
        return 6 # INTERIOR
    elif 'Numberplates' in mat_name:
        return 9 # PLATES
    elif 'BOTTOM' in mat_name:
        # In bottom, check if front bumper (y > 0.4 and x > 2.0 in blender)
        return 8 # UNDERCARRIAGE
    return 8

# Build combined body mesh
body_vertices = [] # [x, y, z] in KIYI coords
body_triangles = [] # (i0, i1, i2, cid)
vert_map = {}

for obj in body_objs:
    mesh = obj.data
    mesh.calc_loop_triangles()
    mw = obj.matrix_world
    
    for tri in mesh.loop_triangles:
        mat_name = obj.material_slots[tri.material_index].material.name if tri.material_index < len(obj.material_slots) and obj.material_slots[tri.material_index].material else ''
        cid = get_body_cid(obj.name, mat_name)
        
        tri_v_indices = []
        for loop_idx in tri.loops:
            loop = mesh.loops[loop_idx]
            vert = mesh.vertices[loop.vertex_index]
            
            # Position in world coords
            co = mw @ vert.co
            # KIYI coords: X_k = -Y_b, Y_k = Z_b, Z_k = -X_b
            kx = round(-co.y, 4)
            ky = round(co.z, 4)
            kz = round(-co.x, 4)
            
            # Normal for seam splitting
            ln = mw.to_3x3() @ loop.normal
            ln.normalize()
            knx = round(-ln.y, 2)
            kny = round(ln.z, 2)
            knz = round(-ln.x, 2)
            
            key = (kx, ky, kz, knx, kny, knz, cid)
            if key not in vert_map:
                idx = len(body_vertices)
                vert_map[key] = idx
                body_vertices.append((kx, ky, kz))
            else:
                idx = vert_map[key]
            tri_v_indices.append(idx)
            
        body_triangles.append((tri_v_indices[0], tri_v_indices[1], tri_v_indices[2], cid))

print(f'Body unique vertices: {len(body_vertices)}, triangles: {len(body_triangles)}')

# Build Front-Left wheel mesh
fl_wheel = bpy.data.objects.get('Phoenix445_WheelStock_FL_RB1c_Tire_1k_0')
fl_caliper = bpy.data.objects.get('Phoenix445_CaliperStock_FL_RB1c_Tire_1k_0')
center = (1.498, 0.902, 0.324)

wheel_vertices = []
wheel_triangles = []
wvert_map = {}

for obj in [fl_wheel, fl_caliper]:
    mesh = obj.data
    mesh.calc_loop_triangles()
    mw = obj.matrix_world
    is_caliper = ('Caliper' in obj.name)
    
    for tri in mesh.loop_triangles:
        tri_v_indices = []
        # Determine wheel part ID:
        # 0: Tire rubber (r >= 0.28)
        # 1: 5 Spokes (r >= 0.08 and r < 0.24)
        # 2: Rim Lip & Hub (Chrome/Silver)
        # 3: Caliper & Brake Disc
        
        # Calculate triangle center to determine part
        pts = [mw @ mesh.vertices[mesh.loops[l_idx].vertex_index].co for l_idx in tri.loops]
        c_x = sum(p.x - center[0] for p in pts) / 3.0
        c_y = sum(p.y - center[1] for p in pts) / 3.0
        c_z = sum(p.z - center[2] for p in pts) / 3.0
        # Radius from axle (in Blender, axle is Y, so radius in X-Z)
        r = math.hypot(c_x, c_z)
        
        if is_caliper:
            pid = 2 # Caliper / Disc
        elif r >= 0.28:
            pid = 0 # Tire rubber
        elif r < 0.08:
            pid = 3 # Hub cap & lug nuts
        elif r >= 0.24:
            pid = 3 # Outer chrome rim lip
        else:
            pid = 1 # 5 alloy spokes
            
        for loop_idx in tri.loops:
            loop = mesh.loops[loop_idx]
            vert = mesh.vertices[loop.vertex_index]
            
            co = mw @ vert.co
            co_x = co.x - center[0]
            co_y = co.y - center[1]
            co_z = co.z - center[2]
            
            # KIYI coords: X_k = -Y_b, Y_k = Z_b, Z_k = -X_b
            kx = round(-co_y, 4)
            ky = round(co_z, 4)
            kz = round(-co_x, 4)
            
            ln = mw.to_3x3() @ loop.normal
            ln.normalize()
            knx = round(-ln.y, 2)
            kny = round(ln.z, 2)
            knz = round(-ln.x, 2)
            
            key = (kx, ky, kz, knx, kny, knz, pid)
            if key not in wvert_map:
                idx = len(wheel_vertices)
                wvert_map[key] = idx
                wheel_vertices.append((kx, ky, kz))
            else:
                idx = wvert_map[key]
            tri_v_indices.append(idx)
            
        wheel_triangles.append((tri_v_indices[0], tri_v_indices[1], tri_v_indices[2], pid))

print(f'Wheel unique vertices: {len(wheel_vertices)}, triangles: {len(wheel_triangles)}')

# Pack vertices and triangles to base64
def pack_mesh(verts, tris):
    min_x = min(v[0] for v in verts)
    max_x = max(v[0] for v in verts)
    min_y = min(v[1] for v in verts)
    max_y = max(v[1] for v in verts)
    min_z = min(v[2] for v in verts)
    max_z = max(v[2] for v in verts)
    
    sx = max_x - min_x or 1.0
    sy = max_y - min_y or 1.0
    sz = max_z - min_z or 1.0
    
    v_bytes = bytearray()
    for x, y, z in verts:
        v_bytes.extend(struct.pack('<hhh', int(round(x * 1000)), int(round(y * 1000)), int(round(z * 1000))))
        
    t_bytes = bytearray()
    for i0, i1, i2, cid in tris:
        t_bytes.extend(struct.pack('<HHHB', i0, i1, i2, cid))
        
    bounds = [round(min_x, 3), round(max_x, 3), round(min_y, 3), round(max_y, 3), round(min_z, 3), round(max_z, 3)]
    v_b64 = base64.b64encode(v_bytes).decode('ascii')
    t_b64 = base64.b64encode(t_bytes).decode('ascii')
    return bounds, len(verts), len(tris), v_b64, t_b64

def clamp(v, lo, hi):
    return max(lo, min(hi, v))

b_bounds, b_vc, b_tc, b_vb64, b_tb64 = pack_mesh(body_vertices, body_triangles)
w_bounds, w_vc, w_tc, w_vb64, w_tb64 = pack_mesh(wheel_vertices, wheel_triangles)

out_json = {
    'body_bounds': b_bounds,
    'body_vcount': b_vc,
    'body_tcount': b_tc,
    'body_verts': b_vb64,
    'body_tris': b_tb64,
    'wheel_bounds': w_bounds,
    'wheel_vcount': w_vc,
    'wheel_tcount': w_tc,
    'wheel_verts': w_vb64,
    'wheel_tris': w_tb64
}

import json
out_file = r'c:\Users\aslan\Downloads\KIYI-2.1-integration-candidate\KIYI-2.1-candidate\scripts\phoenix_direct_packed.json'
with open(out_file, 'w') as f:
    json.dump(out_json, f)

print(f'Successfully packed Phoenix 455! Output size: {os.path.getsize(out_file)} bytes')
