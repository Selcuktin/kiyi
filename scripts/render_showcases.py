import bpy, os, mathutils, math

artifact_dir = r"C:\Users\aslan\.gemini\antigravity\brain\5d01b932-acb0-4a53-9173-c99e7aa7bef6"

def setup_lighting():
    if bpy.context.scene.world is None:
        bpy.context.scene.world = bpy.data.worlds.new("World")
    world = bpy.context.scene.world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.08, 0.09, 0.11, 1.0)
        bg.inputs["Strength"].default_value = 0.5
        
    key = bpy.data.lights.new(name="KeyLight", type="SUN")
    key.energy = 4.0
    key.color = (1.0, 0.98, 0.95)
    key_obj = bpy.data.objects.new(name="KeyLight", object_data=key)
    bpy.context.scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = (math.radians(50), math.radians(15), math.radians(-40))
    
    fill = bpy.data.lights.new(name="FillLight", type="SUN")
    fill.energy = 2.0
    fill.color = (0.7, 0.85, 1.0)
    fill_obj = bpy.data.objects.new(name="FillLight", object_data=fill)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.rotation_euler = (math.radians(35), math.radians(-20), math.radians(130))

def render_car(gltf_path, out_png, cam_pos, cam_target):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(gltf_path))
    
    for o in list(bpy.context.scene.objects):
        if 'Icosphere' in o.name:
            bpy.data.objects.remove(o, do_unlink=True)
            
    setup_lighting()
    
    cam_data = bpy.data.cameras.new(name="Cam")
    cam_data.lens = 48
    cam_obj = bpy.data.objects.new(name="Cam", object_data=cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj
    
    cam_obj.location = cam_pos
    direction = mathutils.Vector(cam_target) - mathutils.Vector(cam_pos)
    rot_quat = direction.to_track_quat('-Z', 'Y')
    cam_obj.rotation_euler = rot_quat.to_euler()
    
    bpy.context.scene.render.resolution_x = 960
    bpy.context.scene.render.resolution_y = 540
    bpy.context.scene.render.filepath = os.path.join(artifact_dir, out_png)
    
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {out_png} successfully")

# 1. Audi e-tron
render_car('cars/2018__audi_e-tron_vision_gran_turismo/scene.gltf', 'audi_etron_showcase.png',
           (4.5, -3.2, 1.8), (0.4, 0.0, 0.4))

# 2. Ford GT
render_car('cars/2019_ford_gt_heritage_edition/scene.gltf', 'ford_gt_showcase.png',
           (-0.035, -0.045, 0.018), (0.0, -0.005, 0.004))
