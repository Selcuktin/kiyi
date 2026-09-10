import bpy, os, mathutils, math, json, base64, struct, sys, site
sys.path.append(site.getusersitepackages())

def run():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf_path = os.path.abspath('cars/2019_ford_gt_heritage_edition/scene.gltf')
    bpy.ops.import_scene.gltf(filepath=gltf_path)
    
    S = 100.0
    
    body_objs = []
    wheel_objs = []
    
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        if 'Icosphere' in o.name: continue
        # Check if vertex coordinates are within car scale (abs < 0.05)
        wc_all = [o.matrix_world @ v.co for v in o.data.vertices]
        if any(abs(v[i]) > 0.05 for v in wc_all for i in range(3)):
            continue
            
        nm = o.name
        if 'Wheel' in nm or 'polySurface' in nm or 'Calliper' in nm or 'Brake' in nm:
            wheel_objs.append(o)
        else:
            body_objs.append(o)
            
    print(f'Ford GT Body objs: {len(body_objs)}, Wheel objs: {len(wheel_objs)}')
    
    # Decimate dense body meshes
    for o in body_objs:
        pcount = len(o.data.polygons)
        if pcount > 3000:
            ratio = 0.12 if pcount > 10000 else 0.25
            mod = o.modifiers.new('Decimate', 'DECIMATE')
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='Decimate')
            print(f'Decimated {o.name}: {pcount} -> {len(o.data.polygons)} polys')
            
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
        if 'ORANGE_PAINT' in mname:
            cid = 1
        elif 'Carbon' in mname:
            cid = 2
        elif 'Window' in mname and 'RED' not in mname:
            cid = 3
        elif 'Light' in mname:
            cid = 4
        elif 'RED_GLASS' in mname:
            cid = 5
        elif 'Engine' in mname or 'Grille' in mname:
            cid = 6
        elif 'Interior' in mname or 'SeatBelt' in mname:
            cid = 7
        elif 'Base' in mname:
            cid = 8
        elif 'OREANGE_GLASS' in mname or 'Badge' in mname:
            cid = 9
        else:
            cid = 0
            
        for tri in mesh.loop_triangles:
            p_indices = []
            for l_idx in tri.loops:
                v = mesh.vertices[mesh.loops[l_idx].vertex_index]
                wc = mat_world @ v.co
                p_indices.append(add_vert(wc.x, wc.y, wc.z))
            raw_tris.append((p_indices[0], p_indices[1], p_indices[2], cid))
            
    print(f'Total Ford GT body: {len(raw_verts)} unique vertices, {len(raw_tris)} triangles')
    
    # Process FL Wheel:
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
        
    wcx = 0.009
    wcy = -0.014
    wcz = 0.0035
    
    fl_objs = []
    for o in wheel_objs:
        wc = o.matrix_world.translation
        if math.hypot(wc.x - wcx, wc.y - wcy) < 0.005:
            fl_objs.append(o)
            
    for o in fl_objs:
        pcount = len(o.data.polygons)
        if pcount > 1000:
            mod = o.modifiers.new('Decimate', 'DECIMATE')
            mod.ratio = 0.15
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='Decimate')
            
        mesh = o.data
        mesh.calc_loop_triangles()
        mat_world = o.matrix_world
        mats = [m.name for m in mesh.materials if m]
        mname = mats[0] if mats else ''
        
        pid = 1
        if 'Calliper' in o.name:
            pid = 2
        elif 'Wheel' in mname:
            pid = 1
        else:
            pid = 0
            
        for tri in mesh.loop_triangles:
            pts = []
            for l_idx in tri.loops:
                v = mesh.vertices[mesh.loops[l_idx].vertex_index]
                wc = mat_world @ v.co
                xk = round(-(wc.x - wcx) * S, 4)
                yk = round((wc.z - wcz) * S, 4)
                zk = round((wc.y - wcy) * S, 4)
                pts.append(add_wvert(xk, yk, zk))
            raw_wtris.append((pts[0], pts[1], pts[2], pid))
            
    minX = min(v[0] for v in raw_verts)
    maxX = max(v[0] for v in raw_verts)
    minY = min(v[1] for v in raw_verts)
    maxY = max(v[1] for v in raw_verts)
    minZ = min(v[2] for v in raw_verts)
    maxZ = max(v[2] for v in raw_verts)
    bounds = [minX, maxX, minY, maxY, minZ, maxZ]
    print(f'Ford GT Body bounds: {bounds}')
    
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
    
    out_json = 'scripts/ford_gt_direct_packed.json'
    with open(out_json, 'w') as f:
        json.dump(packed, f)
        
    print(f'Wrote {out_json}: size={os.path.getsize(out_json)} bytes')

run()
