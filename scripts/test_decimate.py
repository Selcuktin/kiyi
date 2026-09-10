import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

# Apply decimate modifiers to test
decimate_configs = {
    'Phoenix445_Bottom_UCB_BOTTOM_0': 0.2,
    'Phoenix445_Interior_UCB_Interiors_2_0': 0.3,
    'Phoenix445_Suspension_UCB_BOTTOM_0': 0.3,
    'Phoenix445_Body_Phoenix445_Bodymat_0': 0.6,
    'Phoenix445_Hood_Phoenix445_Bodymat_0': 0.7,
    'Phoenix445_WheelStock_FL_RB1c_Tire_1k_0': 0.4
}

for name, ratio in decimate_configs.items():
    obj = bpy.data.objects.get(name)
    if obj:
        mod = obj.modifiers.new(name='Decimate', type='DECIMATE')
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)

# Orange bodymat
bodymat = bpy.data.materials.get('Phoenix445_Bodymat')
if bodymat and bodymat.use_nodes:
    bsdf = bodymat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.88, 0.35, 0.12, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.35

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

bpy.context.scene.render.resolution_x = 640
bpy.context.scene.render.resolution_y = 480
bpy.context.scene.render.filepath = r'imported_models\phoenix_decimated_render.png'

bpy.ops.render.render(write_still=True)

# Count remaining tris
total_tris = 0
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        total_tris += tris

print(f"Decimated Total Tris across all objects: {total_tris}")
