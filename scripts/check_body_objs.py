import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r'imported_models\phoenix_455_71_-_low_poly_model\scene.gltf')

# Categories of objects
paint_names = ['Phoenix445_Body_Phoenix445_Bodymat_0', 'Phoenix445_Hood_Phoenix445_Bodymat_0', 'Phoenix445_Trunkdoor_Phoenix445_Bodymat_0']
glass_names = ['Phoenix445_Windshield_UCB_Lights_and_Glass_Transperent_0', 'Phoenix445_Glass_rear_UCB_Lights_and_Glass_Transperent_0', 
               'Phoenix445_Glass_Driver_UCB_Lights_and_Glass_Transperent_0', 'Phoenix445_Glass_Passenger_UCB_Lights_and_Glass_Transperent_0',
               'Phoenix445_Headlights_glass_UCB_Lights_and_Glass_Transperent_0', 'Phoenix445_Taillights_Glass_UCB_Lights_and_Glass_Transperent_0',
               'Phoenix445_Headlights_Glass001_UCB_Lights_and_Glass_Transperent_0']
chrome_names = ['Phoenix445_Bumper_rear_UCB_BOTTOM_0', 'Phoenix445_Body_Badges_Carbadges_misc_U_0', 'Phoenix455_np_Numberplates_Misk_U_0']
light_names = ['Phoenix445_Headlights_UCB_Lights_and_Glass_0', 'Phoenix445_Brakelights_UCB_Lights_and_Glass_0', 'Phoenix445_Reverse_UCB_Lights_and_Glass_0', 'Phoenix445_Blinkers_UCB_Lights_and_Glass_0']
dark_names = ['Phoenix445_Bottom_UCB_BOTTOM_0', 'Phoenix445_Interior_UCB_Interiors_2_0', 'Phoenix445_Suspension_UCB_BOTTOM_0', 'Phoenix445_Steering_Wheel_UCB_Interiors_2_0', 'Phoenix445_Hood_Inner_UCB_BOTTOM_0']
wheel_names = ['Phoenix445_WheelStock_FL_RB1c_Tire_1k_0', 'Phoenix445_CaliperStock_FL_RB1c_Tire_1k_0']

# Select all non-wheel objects, apply transformations
body_objs = []
for name in paint_names + glass_names + chrome_names + light_names + dark_names:
    obj = bpy.data.objects.get(name)
    if obj:
        body_objs.append(obj)

print(f"Found {len(body_objs)} body objects")
# Calculate triangle count
total_tris = sum(sum(len(p.vertices)-2 for p in obj.data.polygons) for obj in body_objs)
print(f"Total body tris before decimate: {total_tris}")
