import bpy
import os

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

out_path = r'imported_models\phoenix_455.glb'
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format='GLB',
    use_selection=False,
    export_apply=True
)

size = os.path.getsize(out_path)
print(f"Exported {out_path}: {size} bytes ({size/1024:.1f} KB)")
