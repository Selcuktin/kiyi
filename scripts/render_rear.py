import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

# Orange bodymat
bodymat = bpy.data.materials.get('Phoenix445_Bodymat')
if bodymat:
    bsdf = bodymat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.88, 0.35, 0.12, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.35

# Rear Camera
cam_data = bpy.data.cameras.new('Camera')
cam = bpy.data.objects.new('Camera', cam_data)
bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
cam.location = (-4.5, 3.5, 2.0)

# Target empty
target = bpy.data.objects.new("Target", None)
target.location = (-0.5, 0.0, 0.6)
bpy.context.scene.collection.objects.link(target)

track = cam.constraints.new(type='TRACK_TO')
track.target = target
track.track_axis = 'TRACK_NEGATIVE_Z'
track.up_axis = 'UP_Y'

# Sun light
light_data = bpy.data.lights.new(name="Sun", type='SUN')
light_data.energy = 5.0
light = bpy.data.objects.new(name="Sun", object_data=light_data)
bpy.context.scene.collection.objects.link(light)
light.location = (-5.0, 5.0, 6.0)
track_light = light.constraints.new(type='TRACK_TO')
track_light.target = target
track_light.track_axis = 'TRACK_NEGATIVE_Z'
track_light.up_axis = 'UP_Y'

bpy.context.scene.render.resolution_x = 640
bpy.context.scene.render.resolution_y = 480
bpy.context.scene.render.filepath = r'imported_models\phoenix_rear_render.png'

bpy.ops.render.render(write_still=True)
print("Rendered rear view successfully")
