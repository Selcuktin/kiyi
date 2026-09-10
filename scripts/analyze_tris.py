import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

print("--- Triangle count breakdown ---")
total_tris = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        total_tris += tris
        print(f"{obj.name:45s}: {len(obj.data.vertices):5d} verts, {tris:5d} tris")

print(f"\nTotal: {total_tris} tris")
