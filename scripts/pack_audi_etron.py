import bpy, os, mathutils, math, json, base64, struct, sys, site
sys.path.append(site.getusersitepackages())
from PIL import Image

def run():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf_path = os.path.abspath('cars/2018__audi_e-tron_vision_gran_turismo/scene.gltf')
    bpy.ops.import_scene.gltf(filepath=gltf_path)
    
    # Audi e-tron coordinate system in Blender:
    # +X is Front (+2.38), -X is Rear (-2.67). Center along X is ~ -0.14.
    # +Y is Left (+1.11), -Y is Right (-1.11).
    # +Z is Up (+1.02), lowest point of tires is at -0.19.
    # Wheel centers: Front X ~ 1.38, Rear X ~ -1.37. Axle track width ~ 1.84.
    # Wheel radius ~ 0.36.
    
    # We map to KIYI coordinates:
    # X_k = -Y_b (Left is -X_k, Right is +X_k)
    # Y_k = Z_b - Z_ground (Ground level at 0, Y_k is Up)
    # Z_k = -(X_b - X_center) (Front is -Z_k, Rear is +Z_k)
    
    # Let's verify objects
    body_objs = []
    wheel_objs = []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        nm = o.name
        if nm in ['Object_17', 'Object_18', 'Object_19', 'Object_20', 'Object_21']:
            wheel_objs.append(o)
        else:
            body_objs.append(o)
            
    print(f'Body objs: {len(body_objs)}, Wheel objs: {len(wheel_objs)}')
    
    # Load texture for skin2
    skin_img = bpy.data.images.get('HEADLIGHTGLASS_SKIN2_baseColor.png')
    skin_w, skin_h = (skin_img.size[0], skin_img.size[1]) if skin_img else (0, 0)
    skin_pixels = skin_img.pixels[:] if skin_img else None
    
    def get_skin_color(uv):
        if not skin_pixels or not uv: return (0.9, 0.9, 0.9)
        u, v = uv[0] % 1.0, uv[1] % 1.0
        px = max(0, min(skin_w - 1, int(u * skin_w)))
        py = max(0, min(skin_h - 1, int(v * skin_h)))
        idx = (py * skin_w + px) * 4
        return (skin_pixels[idx], skin_pixels[idx+1], skin_pixels[idx+2])
        
    def classify_skin_color(r, g, b):
        # Audi Sport livery:
        # Red: r > 0.6 and g < 0.2 and b < 0.2 -> cid = 1 (Audi Sport Red)
        # Yellow/Green neon: r > 0.6 and g > 0.6 and b < 0.3 -> cid = 3 (e-tron Neon)
        # Dark/Black: r < 0.2 and g < 0.2 and b < 0.2 -> cid = 2 (Carbon/Dark)
        # White/Silver: r > 0.7 and g > 0.7 and b > 0.7 -> cid = 0 (Body Paint)
        # Mid grey: cid = 2
        if r > 0.55 and g < 0.25 and b < 0.25:
            return 1 # Audi Red
        elif r > 0.6 and g > 0.6 and b < 0.35:
            return 3 # e-tron Neon Yellow
        elif r < 0.22 and g < 0.22 and b < 0.25:
            return 2 # Carbon Anthracite
        elif r > 0.65 and g > 0.65 and b > 0.65:
            return 0 # Dynamic Paint / White Base
        else:
            return 2 # Dark trim
            
    # Center along X (front to rear) between front and rear axles
    # Front axle = +1.378, Rear axle = -1.372 -> Center = 0.003
    x_center = 0.003
    z_ground = -0.19 # Lowest tire contact
    
    # Decimate high-poly body objects to achieve clean performance
    for o in body_objs:
        pcount = len(o.data.polygons)
        if pcount > 3000:
            ratio = 0.18 if pcount > 20000 else 0.35
            mod = o.modifiers.new('Decimate', 'DECIMATE')
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='Decimate')
            print(f'Decimated {o.name}: {pcount} -> {len(o.data.polygons)} polys')
            
    # Collect all body triangles
    # Transformation: X_k = -Y_b, Y_k = Z_b - z_ground, Z_k = -(X_b - x_center)
    raw_verts = []
    raw_tris = []
    vmap = {}
    
    def add_vert(x_b, y_b, z_b):
        xk = round(-y_b, 4)
        yk = round(z_b - z_ground, 4)
        zk = round(-(x_b - x_center), 4)
        key = (int(xk * 1000), int(yk * 1000), int(zk * 1000))
        if key in vmap:
            return vmap[key]
        idx = len(raw_verts)
        vmap[key] = idx
        raw_verts.append((xk, yk, zk))
        return idx
        
    for o in body_objs:
        mat_world = o.matrix_world
        mesh = o.data
        mesh.calc_loop_triangles()
        uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None
        mats = [m.name for m in mesh.materials if m]
        mname = mats[0] if mats else ''
        
        for tri in mesh.loop_triangles:
            p_indices = []
            uvs = []
            for l_idx in tri.loops:
                loop = mesh.loops[l_idx]
                v = mesh.vertices[loop.vertex_index]
                wc = mat_world @ v.co
                p_indices.append(add_vert(wc.x, wc.y, wc.z))
                if uv_layer:
                    uvs.append(uv_layer[l_idx].uv)
                    
            # Determine color ID
            cid = 0
            if 'SKIN2' in mname:
                # Sample average UV
                if uvs:
                    avg_uv = ((uvs[0][0] + uvs[1][0] + uvs[2][0])/3, (uvs[0][1] + uvs[1][1] + uvs[2][1])/3)
                    r, g, b = get_skin_color(avg_uv)
                    cid = classify_skin_color(r, g, b)
                else:
                    cid = 0
            elif 'INTERIOR' in mname:
                cid = 8 # Interior
            elif 'DULLPLASTIC' in mname or 'BOTTOM' in mname:
                cid = 2 # Carbon / Dark
            elif 'HEADLIGHTGLASS' in mname:
                # Check if front or rear based on vertex Z_k
                zk_avg = (raw_verts[p_indices[0]][2] + raw_verts[p_indices[1]][2] + raw_verts[p_indices[2]][2])/3
                if zk_avg < -0.8: # Front
                    cid = 6 # Headlight LED
                elif zk_avg > 0.8: # Rear
                    cid = 7 # Taillight Red
                else:
                    cid = 5 # Tinted glass
            elif 'ALUMINUM' in mname or 'CHROME' in mname or 'BADGING' in mname:
                cid = 4 # Silver / Badges
            else:
                cid = 2
                
            raw_tris.append((p_indices[0], p_indices[1], p_indices[2], cid))
            
    print(f'Total body: {len(raw_verts)} unique vertices, {len(raw_tris)} triangles')
    
    # Process Wheels:
    # Pick Object_20 (Front Left rim) + tire portion of Object_21
    # Center of Object_20 in Blender: X=1.379, Y=0.920, Z=0.171
    # Radius ~ 0.36
    raw_wverts = []
    raw_wtris = []
    wvmap = {}
    
    def add_wvert(wx, wy, wz):
        key = (int(wx * 1000), int(wy * 1000), int(wz * 1000))
        if key in wvmap: return wvmap[key]
        idx = len(raw_wverts)
        wvmap[key] = idx
        raw_wverts.append((wx, wy, wz))
        return idx
        
    rim_obj = bpy.data.objects.get('Object_20') # Front Left Rim
    tire_obj = bpy.data.objects.get('Object_21') # Tires
    
    # Decimate rim
    if len(rim_obj.data.polygons) > 1000:
        mod = rim_obj.modifiers.new('Decimate', 'DECIMATE')
        mod.ratio = 0.08
        bpy.context.view_layer.objects.active = rim_obj
        bpy.ops.object.modifier_apply(modifier='Decimate')
        
    # Rim center in Blender:
    rim_cx = 1.379
    rim_cy = 0.920
    rim_cz = 0.171
    
    # Coordinate mapping for wheel centered at (0, 0, 0):
    # In Blender FL wheel: X is forward, Z is up, Y is left (outward).
    # In KIYI wheel local space: X is wheel axis (outward = -X), Y is up, Z is forward.
    # So:
    # X_kw = -(Y_b - rim_cy)
    # Y_kw = (Z_b - rim_cz)
    # Z_kw = -(X_b - rim_cx)
    
    rim_mesh = rim_obj.data
    rim_mat = rim_obj.matrix_world
    rim_mesh.calc_loop_triangles()
    
    for tri in rim_mesh.loop_triangles:
        pts = []
        for l_idx in tri.loops:
            v = rim_mesh.vertices[rim_mesh.loops[l_idx].vertex_index]
            wc = rim_mat @ v.co
            xk = round(-(wc.y - rim_cy), 4)
            yk = round(wc.z - rim_cz, 4)
            zk = round(-(wc.x - rim_cx), 4)
            pts.append(add_wvert(xk, yk, zk))
        # pid = 1 for rim
        raw_wtris.append((pts[0], pts[1], pts[2], 1))
        
    # Add tire from Object_21 (front left quadrant: X > 0.5, Y > 0.5)
    tire_mesh = tire_obj.data
    tire_mat = tire_obj.matrix_world
    tire_mesh.calc_loop_triangles()
    
    for tri in tire_mesh.loop_triangles:
        loop_verts = [tire_mat @ tire_mesh.vertices[tire_mesh.loops[li].vertex_index].co for li in tri.loops]
        # Check if in front left quadrant (X > 0.5 and Y > 0.5)
        if all(v.x > 0.4 and v.y > 0.4 for v in loop_verts):
            pts = []
            for wc in loop_verts:
                xk = round(-(wc.y - rim_cy), 4)
                yk = round(wc.z - rim_cz, 4)
                zk = round(-(wc.x - rim_cx), 4)
                pts.append(add_wvert(xk, yk, zk))
            # pid = 0 for rubber tire
            raw_wtris.append((pts[0], pts[1], pts[2], 0))
            
    print(f'Total wheel: {len(raw_wverts)} unique vertices, {len(raw_wtris)} triangles')
    
    # Calculate bounds
    minX = min(v[0] for v in raw_verts)
    maxX = max(v[0] for v in raw_verts)
    minY = min(v[1] for v in raw_verts)
    maxY = max(v[1] for v in raw_verts)
    minZ = min(v[2] for v in raw_verts)
    maxZ = max(v[2] for v in raw_verts)
    bounds = [minX, maxX, minY, maxY, minZ, maxZ]
    print(f'Body bounds: {bounds}')
    
    # Quantize and pack
    vbytes = bytearray()
    for (x, y, z) in raw_verts:
        vbytes.extend(struct.pack('<hhh', int(round(x * 1000)), int(round(y * 1000)), int(round(z * 1000))))
        
    tbytes = bytearray()
    for (i0, i1, i2, cid) in raw_tris:
        tbytes.extend(struct.pack('<HHHB', i0, i1, i2, cid))
        
    wvbytes = bytearray()
    for (x, y, z) in raw_wverts:
        wvbytes.extend(struct.pack('<hhh', int(round(x * 1000)), int(round(y * 1000)), int(round(z * 1000))))
        
    wtbytes = bytearray()
    for (i0, i1, i2, pid) in raw_wtris:
        wtbytes.extend(struct.pack('<HHHB', i0, i1, i2, pid))
        
    packed = {
        'body_bounds': [round(x, 3) for x in bounds],
        'body_vcount': len(raw_verts),
        'body_tcount': len(raw_tris),
        'body_verts': base64.b64encode(vbytes).decode('ascii'),
        'body_tris': base64.b64encode(tbytes).decode('ascii'),
        'wheel_vcount': len(raw_wverts),
        'wheel_tcount': len(raw_wtris),
        'wheel_verts': base64.b64encode(wvbytes).decode('ascii'),
        'wheel_tris': base64.b64encode(wtbytes).decode('ascii')
    }
    
    out_json = 'scripts/audi_etron_direct_packed.json'
    with open(out_json, 'w') as f:
        json.dump(packed, f)
        
    print(f'Wrote {out_json}: size={os.path.getsize(out_json)} bytes')

run()
