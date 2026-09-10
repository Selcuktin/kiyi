import json
import struct

with open('imported_models/phoenix_455_71_-_low_poly_model/scene.gltf', 'r', encoding='utf-8') as f:
    gltf = json.load(f)

with open('imported_models/phoenix_455_71_-_low_poly_model/scene.bin', 'rb') as f:
    bin_data = f.read()

def get_accessor_data(acc_idx):
    acc = gltf['accessors'][acc_idx]
    bv = gltf['bufferViews'][acc['bufferView']]
    offset = (bv.get('byteOffset', 0)) + (acc.get('byteOffset', 0))
    count = acc['count']
    comp_type = acc['componentType']
    type_ = acc['type']
    num_comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[type_]
    
    fmt_char = {5126: 'f', 5123: 'H', 5121: 'B', 5125: 'I', 5122: 'h'}[comp_type]
    stride = bv.get('byteStride', num_comps * struct.calcsize(fmt_char))
    
    data = []
    elem_size = struct.calcsize(fmt_char)
    for i in range(count):
        elem_offset = offset + i * stride
        vals = struct.unpack_from(f'{num_comps}{fmt_char}', bin_data, elem_offset)
        data.extend(vals)
    return data, count, num_comps

# Let's inspect each mesh
for m_idx, mesh in enumerate(gltf['meshes']):
    prim = mesh['primitives'][0]
    pos_data, pos_count, _ = get_accessor_data(prim['attributes']['POSITION'])
    xs = pos_data[0::3]
    ys = pos_data[1::3]
    zs = pos_data[2::3]
    indices_count = 0
    if 'indices' in prim:
        ind_data, indices_count, _ = get_accessor_data(prim['indices'])
    print(f"Mesh {m_idx:2d} ({mesh['name']}): verts={pos_count}, tris={indices_count//3 if indices_count else pos_count//3}")
    print(f"   X: [{min(xs):.3f}, {max(xs):.3f}]  Y: [{min(ys):.3f}, {max(ys):.3f}]  Z: [{min(zs):.3f}, {max(zs):.3f}]")
