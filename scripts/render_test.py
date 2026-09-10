import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

# Add camera
cam_data = bpy.data.cameras.new('Camera')
cam = bpy.data.objects.new('Camera', cam_data)
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam

cam.location = (4.5, -4.5, 2.5)
cam.rotation_euler = (math.radians(65), 0, math.radians(45))

# Add light
light_data = bpy.data.lights.new(name="Sun", type='SUN')
light_data.energy = 4.0
light = bpy.data.objects.new(name="Sun", object_data=light_data)
bpy.context.scene.collection.objects.link(light)
light.rotation_euler = (math.radians(45), math.radians(30), 0)

# Render settings
bpy.context.scene.render.resolution_x = 640
bpy.context.scene.render.resolution_y = 480
bpy.context.scene.render.filepath = r'imported_models\phoenix_render.png'

bpy.ops.render.render(write_still=True)
print("Rendered to imported_models/phoenix_render.png")
