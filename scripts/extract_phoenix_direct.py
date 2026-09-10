import bpy, os, sys, math
from PIL import Image

# Path to model
car_dir = r'c:\Users\aslan\Downloads\KIYI-2.1-integration-candidate\KIYI-2.1-candidate\cars\phoenix_455_71_-_low_poly_model'
gltf = os.path.join(car_dir, 'scene.gltf')
tex_dir = os.path.join(car_dir, 'textures')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=gltf)

# Load textures using PIL
textures = {}
for fn in os.listdir(tex_dir):
    p = os.path.join(tex_dir, fn)
    try:
        textures[fn] = Image.open(p).convert('RGB')
    except:
        pass

print('Loaded textures:', list(textures.keys()))

wheel_names = [o.name for o in bpy.data.objects if 'WheelStock' in o.name or 'CaliperStock' in o.name]
body_objs = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in wheel_names]

def sample_tex(img, u, v):
    w, h = img.size
    px = int((u % 1.0) * (w - 1))
    py = int((1.0 - (v % 1.0)) * (h - 1))
    r, g, b = img.getpixel((px, py))
    return [round(r / 255.0, 3), round(g / 255.0, 3), round(b / 255.0, 3)]

def get_triangles(obj, is_wheel=False, center=(0,0,0)):
    mesh = obj.data
    mesh.calc_loop_triangles()
    uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None
    
    mat_tex = {}
    for slot in obj.material_slots:
        if not slot.material: continue
        mname = slot.material.name
        tex_file = None
        for k in textures:
            if mname in k:
                tex_file = textures[k]
                break
        mat_tex[mname] = tex_file

    triangles = []
    mw = obj.matrix_world
    
    for tri in mesh.loop_triangles:
        mat_name = obj.material_slots[tri.material_index].material.name if tri.material_index < len(obj.material_slots) and obj.material_slots[tri.material_index].material else ''
        tex_img = mat_tex.get(mat_name)
        
        is_paint = ('Bodymat' in mat_name)
        is_glass = ('Transperent' in mat_name)
        is_chrome = ('BOTTOM' in mat_name and 'Bumper' in obj.name) or ('Badges' in obj.name)
        
        tri_pts = []
        tri_norms = []
        tri_colors = []
        
        for loop_idx in tri.loops:
            loop = mesh.loops[loop_idx]
            v_idx = loop.vertex_index
            vert = mesh.vertices[v_idx]
            
            co = mw @ vert.co
            co_x = co.x - center[0]
            co_y = co.y - center[1]
            co_z = co.z - center[2]
            
            # KIYI coords: X_k = -Y_b, Y_k = Z_b, Z_k = -X_b
            kx = -co_y
            ky = co_z
            kz = -co_x
            tri_pts.append([round(kx, 4), round(ky, 4), round(kz, 4)])
            
            ln = mw.to_3x3() @ loop.normal
            ln.normalize()
            knx = -ln.y
            kny = ln.z
            knz = -ln.x
            tri_norms.append([round(knx, 4), round(kny, 4), round(knz, 4)])
            
            if is_paint:
                c = [-1, -1, -1]
            elif is_glass:
                c = [0.08, 0.14, 0.18]
            elif is_chrome:
                c = [0.92, 0.94, 0.96]
            elif tex_img and uv_layer:
                uv = uv_layer[loop_idx].uv
                c = sample_tex(tex_img, uv[0], uv[1])
            elif 'Lights' in mat_name:
                if 'Headlight' in obj.name:
                    c = [0.98, 0.95, 0.85]
                elif 'Brake' in obj.name:
                    c = [0.85, 0.12, 0.10]
                elif 'Blinker' in obj.name:
                    c = [0.95, 0.55, 0.05]
                else:
                    c = [0.80, 0.80, 0.80]
            elif 'Interiors' in mat_name:
                c = [0.14, 0.15, 0.17]
            else:
                c = [0.75, 0.78, 0.80]
            tri_colors.append(c)
            
        triangles.append({
            'pts': tri_pts,
            'norms': tri_norms,
            'colors': tri_colors,
            'is_paint': is_paint,
            'is_glass': is_glass,
            'mat': mat_name
        })
        
    return triangles

print('Processing body objects...')
all_body_tris = []
for o in body_objs:
    t = get_triangles(o)
    all_body_tris.extend(t)
print(f'Total body triangles: {len(all_body_tris)}')

fl_wheel = bpy.data.objects.get('Phoenix445_WheelStock_FL_RB1c_Tire_1k_0')
fl_caliper = bpy.data.objects.get('Phoenix445_CaliperStock_FL_RB1c_Tire_1k_0')
center = (1.498, 0.902, 0.324)

print('Processing wheel objects...')
wheel_tris = []
wheel_tris.extend(get_triangles(fl_wheel, is_wheel=True, center=center))
wheel_tris.extend(get_triangles(fl_caliper, is_wheel=True, center=center))
print(f'Total wheel triangles: {len(wheel_tris)}')

paint_tris = sum(1 for t in all_body_tris if t['is_paint'])
glass_tris = sum(1 for t in all_body_tris if t['is_glass'])
chrome_tris = sum(1 for t in all_body_tris if 'BOTTOM' in t['mat'] or 'Badges' in t['mat'])
print(f'Body composition: Paint={paint_tris}, Glass={glass_tris}, Chrome/Mech={chrome_tris}, Other={len(all_body_tris)-paint_tris-glass_tris-chrome_tris}')
