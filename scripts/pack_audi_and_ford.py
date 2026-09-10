import bpy, os, mathutils, math, json, base64, struct

def clean_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def sample_mat_color(mat, uv=None):
    if not mat:
        return (0.8, 0.8, 0.8)
    if mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == "TEX_IMAGE" and n.image and uv is not None:
                img = n.image
                w, h = img.size
                if w > 0 and h > 0:
                    px = max(0, min(w - 1, int((uv[0] % 1.0) * w)))
                    py = max(0, min(h - 1, int((uv[1] % 1.0) * h)))
                    try:
                        idx = (py * w + px) * 4
                        p = img.pixels
                        return (p[idx], p[idx+1], p[idx+2])
                    except:
                        pass
            elif n.type == "BSDF_PRINCIPLED":
                c = n.inputs["Base Color"].default_value
                return (c[0], c[1], c[2])
    return (0.8, 0.8, 0.8)

def quantize_and_pack(verts, tris, scale_box):
    # scale_box = [minX, maxX, minY, maxY, minZ, maxZ]
    # Quantize to int16
    vbytes = bytearray()
    for (x, y, z) in verts:
        nx = int(round(x * 1000.0))
        ny = int(round(y * 1000.0))
        nz = int(round(z * 1000.0))
        vbytes.extend(struct.pack("<hhh", nx, ny, nz))
        
    tbytes = bytearray()
    for (i0, i1, i2, cid) in tris:
        tbytes.extend(struct.pack("<HHHB", i0, i1, i2, cid))
        
    return {
        "bounds": [round(x, 3) for x in scale_box],
        "vcount": len(verts),
        "tcount": len(tris),
        "verts": base64.b64encode(vbytes).decode("ascii"),
        "tris": base64.b64encode(tbytes).decode("ascii")
    }

print("pack_audi_and_ford.py loaded successfully")
