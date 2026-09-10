import bpy

# Clear existing objects
bpy.ops.wm.read_factory_settings(use_empty=True)

# Import Phoenix 455
gltf_path = r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf'
bpy.ops.import_scene.gltf(filepath=gltf_path)

print("\n--- Imported Objects ---")
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        bbox_corners = [obj.matrix_world @ v.co for v in obj.data.vertices]
        min_x = min(v.x for v in bbox_corners)
        max_x = max(v.x for v in bbox_corners)
        min_y = min(v.y for v in bbox_corners)
        max_y = max(v.y for v in bbox_corners)
        min_z = min(v.z for v in bbox_corners)
        max_z = max(v.z for v in bbox_corners)
        print(f"{obj.name:45s} | X:[{min_x:6.2f},{max_x:6.2f}] Y:[{min_y:6.2f},{max_y:6.2f}] Z:[{min_z:6.2f},{max_z:6.2f}] | loc: {obj.matrix_world.translation}")
