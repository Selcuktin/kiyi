import json
import os

path = 'imported_models/phoenix_455_71_-_low_poly_model/scene.gltf'
with open(path, 'r', encoding='utf-8') as f:
    d = json.load(f)

print('Nodes count:', len(d.get('nodes', [])))
for i, n in enumerate(d.get('nodes', [])):
    if 'mesh' in n:
        print(f"Node {i}: {n.get('name')} -> Mesh {n['mesh']}")

print('\nMaterials count:', len(d.get('materials', [])))
for i, m in enumerate(d.get('materials', [])):
    pbr = m.get('pbrMetallicRoughness', {})
    baseCol = pbr.get('baseColorFactor', None)
    baseTex = pbr.get('baseColorTexture', None)
    print(f"Material {i}: {m.get('name')}, baseCol={baseCol}, baseTex={baseTex}")

print('\nMeshes count:', len(d.get('meshes', [])))
for i, m in enumerate(d.get('meshes', [])):
    prims = m.get('primitives', [])
    print(f"Mesh {i}: {m.get('name')}, prims={len(prims)}, mat={[p.get('material') for p in prims]}")
