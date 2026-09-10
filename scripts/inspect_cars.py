import bpy, os, mathutils

cars = [
    'cars/2018__audi_e-tron_vision_gran_turismo/scene.gltf',
    'cars/2019_ford_gt_heritage_edition/scene.gltf',
    'cars/2019_nascar_ford_mustang/scene.gltf',
    'cars/2020_nascar_chevrolet_camaro_zl1_1le/scene.gltf'
]

for car in cars:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=car)
    print(f'=== {car} ===')
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': continue
        mat = o.matrix_world
        bb = [mat @ mathutils.Vector(c) for c in o.bound_box]
        center = sum(bb, mathutils.Vector((0,0,0))) / 8.0
        mats = [m.name for m in o.data.materials if m]
        nm = o.name.lower()
        mat_str = ' '.join(mats).lower()
        if any(k in nm or k in mat_str for k in ['red', 'tail', 'headlight', 'front', 'rear']):
            mname = mats[0] if mats else ''
            print(f'  {o.name} ({mname}): center=[{center.x:.3f}, {center.y:.3f}, {center.z:.3f}]')
