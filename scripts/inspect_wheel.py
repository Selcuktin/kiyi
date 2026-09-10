import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

wheel = bpy.data.objects['Phoenix445_WheelStock_FL_RB1c_Tire_1k_0']
print("Wheel local transform matrix:")
print(wheel.matrix_local)
print("Wheel world transform matrix:")
print(wheel.matrix_world)

verts = [v.co for v in wheel.data.vertices]
print(f"Local bounds: X:[{min(v.x for v in verts):.3f}, {max(v.x for v in verts):.3f}] Y:[{min(v.y for v in verts):.3f}, {max(v.y for v in verts):.3f}] Z:[{min(v.z for v in verts):.3f}, {max(v.z for v in verts):.3f}]")
