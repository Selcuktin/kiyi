import bpy, os, mathutils, math, json, base64, struct, sys, site
sys.path.append(site.getusersitepackages())

def pack_nascar(car_path, out_json, car_name, S=100.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(car_path))
    
    body_objs = []
    wheel_objs = []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        if 'Icosphere' in o.name: continue
        wc_all = [o.matrix_world @ v.co for v in o.data.vertices]
        if any(abs(v[i]) > 0.06 for v in wc_all for i in range(3)):
            continue
        nm = o.name
        if 'wheel' in nm.lower() or 'tyre' in nm.lower() or 'rotor' in nm.lower() or 'caliper' in nm.lower():
            wheel_objs.append(o)
        else:
            body_objs.append(o)
            
    print(f'{car_name} Body objs: {len(body_objs)}, Wheel objs: {len(wheel_objs)}')
    
    for o in body_objs:
        pcount = len(o.data.polygons)
        if pcount > 2000:
            ratio = 0.20 if pcount > 8000 else 0.35
            mod = o.modifiers.new('Decimate', 'DECIMATE')
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='Decimate')
            
    raw_verts = []
    raw_tris = []
    vmap = {}
    
    def add_vert(xb, yb, zb):
        xk = round(-xb * S, 4)
        yk = round(zb * S, 4)
        zk = round(yb * S, 4)
        key = (int(xk * 1000), int(yk * 1000), int(zk * 1000))
        if key in vmap: return vmap[key]
        idx = len(raw_verts)
        vmap[key] = idx
        raw_verts.append((xk, yk, zk))
        return idx
        
    for o in body_objs:
        mat_world = o.matrix_world
        mesh = o.data
        mesh.calc_loop_triangles()
        mats = [m.name for m in mesh.materials if m]
        mname = mats[0] if mats else ''
        
        cid = 0
        nm = o.name.lower()
        if 'carbon' in nm or 'carbon' in mname.lower():
            cid = 2
        elif 'glass' in nm or 'window' in nm or 'window' in mname.lower():
            cid = 3
        elif 'light' in nm or 'lights' in mname.lower():
            cid = 4
        elif 'interior' in nm or 'cab' in nm or 'int1' in mname.lower():
            cid = 7
        elif 'grille' in nm or 'chassis' in nm:
            cid = 8
        elif 'paint' in nm or 'ext' in nm or 'coloured' in nm or 'badges' in nm:
            cid = 0 # Dynamic Paint / Livery
        else:
            cid = 0
            
        for tri in mesh.loop_triangles:
            p_indices = []
            for l_idx in tri.loops:
                v = mesh.vertices[mesh.loops[l_idx].vertex_index]
                wc = mat_world @ v.co
                p_indices.append(add_vert(wc.x, wc.y, wc.z))
            raw_tris.append((p_indices[0], p_indices[1], p_indices[2], cid))
            
    # Calculate bounds
    minX = min(v[0] for v in raw_verts)
    maxX = max(v[0] for v in raw_verts)
    minY = min(v[1] for v in raw_verts)
    maxY = max(v[1] for v in raw_verts)
    minZ = min(v[2] for v in raw_verts)
    maxZ = max(v[2] for v in raw_verts)
    bounds = [minX, maxX, minY, maxY, minZ, maxZ]
    print(f'{car_name} Bounds: {bounds}, verts: {len(raw_verts)}, tris: {len(raw_tris)}')
    
    vbytes = bytearray()
    for (x, y, z) in raw_verts:
        vbytes.extend(struct.pack('<hhh', int(round(x * 1000)), int(round(y * 1000)), int(round(z * 1000))))
        
    tbytes = bytearray()
    for (i0, i1, i2, cid) in raw_tris:
        tbytes.extend(struct.pack('<HHHB', i0, i1, i2, cid))
        
    packed = {
        'body_bounds': [round(x, 3) for x in bounds],
        'body_vcount': len(raw_verts),
        'body_tcount': len(raw_tris),
        'body_verts': base64.b64encode(vbytes).decode('ascii'),
        'body_tris': base64.b64encode(tbytes).decode('ascii')
    }
    with open(out_json, 'w') as f:
        json.dump(packed, f)
    print(f'Wrote {out_json}: size={os.path.getsize(out_json)} bytes')

pack_nascar('cars/2019_nascar_ford_mustang/scene.gltf', 'scripts/nascar_mustang_packed.json', 'NASCAR Mustang')
pack_nascar('cars/2020_nascar_chevrolet_camaro_zl1_1le/scene.gltf', 'scripts/nascar_camaro_packed.json', 'NASCAR Camaro')
