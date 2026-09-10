import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

# Inspect objects
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH':
        continue
    # If it's bottom undercarriage or hidden interior parts, check impact
    print(f"{obj.name}: {len(obj.data.polygons)} polys")

# Camera
cam_data = bpy.data.cameras.new('Camera')
cam = bpy.data.objects.new('Camera', cam_data)
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
cam.location = (4.0, -3.5, 2.0)
cam.rotation_euler = (math.radians(70), 0, math.radians(50))

# Sun
light_data = bpy.data.lights.new(name="Sun", type='SUN')
light_data.energy = 5.0
light = bpy.data.objects.new(name="Sun", object_data=light_data)
bpy.context.scene.collection.objects.link(light)
light.rotation_euler = (math.radians(50), math.radians(25), math.radians(-30))

# Let's change Bodymat to classic orange/copper (#f07849 = sRGB [0.94, 0.47, 0.28])
bodymat = bpy.data.materials.get('Phoenix445_Bodymat')
if bodymat and bodymat.use_nodes:
    bsdf = bodymat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.88, 0.35, 0.12, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.35

bpy.context.scene.render.resolution_x = 640
bpy.context.scene.render.resolution_y = 480
bpy.context.scene.render.filepath = r'imported_models\phoenix_orange_render.png'

bpy.ops.render.render(write_still=True)
print("Rendered orange Phoenix to imported_models/phoenix_orange_render.png")
