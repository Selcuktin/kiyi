"""KIYI 2.1 — Blender 5.2 Forza Night GP & Stunt Parkour Circuit Generator.

Builds a purpose-designed, mobile-friendly multiplayer night racing circuit in
Blender 5.2 that aligns to the millimeter with KIYI's core.js physics:
  - 21.4 m wide wet reflective asphalt ribbon (MC_ASPHALT = 0.02, puddle shader!)
  - Red/white beveled apex kerbs & glowing cyan/magenta motorsport Armco barriers
  - Signature 8.27 m dual-arch parabolic suspension bridge (exact ARCH_KZ/ARCH_KY)
  - Signature 8.80 m elevated neon-ribbed overpass flyover + entry/exit ramps
  - 2 optional outer-lane illuminated stunt jump ramps (inner line stays flat!)
  - 6 glowing cyan & amber-gold Speed/Nitro Boost Pads flush with the track
  - 6-car illuminated staggered Formula/Forza start grid (P1..P6) + race gantry
  - Giant glowing amber/cyan corner chevron boards so mobile players read turns early
  - Sculpted Horizon Festival Grandstand, Pit Garages, Race Control Tower,
    Glass Apex Skyscraper, Illuminated Festival Ferris Wheel, Tire Barrier Tower,
    Media Pavilion, stadium floodlight poles, perimeter skyline & coastal bay water.

Every vertex encodes:
  - Smooth/split normals
  - Clean atlas UVs (matching renderer.js 1024x1024 offline facade/signage atlas)
  - Vertex color RGB (with subtle ground/height AO shading)
  - Vertex color Alpha = explicit PBR material code (0.02..0.98)

Outputs:
  dist/assets/city/forza_parkour_gp.glb
  dist/assets/city/forza_parkour_manifest.json
"""

import json
import math
import os
from pathlib import Path

import bmesh
import bpy
import mathutils

REPO = Path(__file__).resolve().parent.parent

# PBR Material alpha codes (decoded by MAIN_FS in renderer.js)
MC_ASPHALT = 0.02
MC_CONCRETE = 0.05
MC_PAINT = 0.12
MC_GLASS_FACADE = 0.20
MC_RESI_FACADE = 0.32
MC_IND_FACADE = 0.44
MC_CARBON = 0.50
MC_METAL = 0.56
MC_CHROME = 0.62
MC_GLASS = 0.68
MC_WATER = 0.735
MC_FOLIAGE = 0.78
MC_RUBBER = 0.82
MC_SIGN_EMISSIVE = 0.88
MC_HEADLIGHT = 0.93
MC_TAILLIGHT = 0.96
MC_EMISSIVE = 0.98

# Exact core.js arch bridge elevation knots along x = 0.14
ARCH_KZ = [-4.0, 2.0, 8.0, 14.0, 20.0, 26.0, 42.0, 48.0, 54.0, 60.0, 66.0, 72.0]
ARCH_KY = [0.0, 1.33, 3.10, 5.38, 7.42, 8.27, 8.27, 7.42, 6.16, 3.70, 1.33, 0.0]

# Exact core.js 41 waypoints (closed loop, road width = 21.4 m)
RAW_WAYPOINTS = [
    (0.14, 168.50),
    (0.14, 140.00),
    (0.14, 103.52),
    (0.14, 72.50),
    (0.14, 35.00),
    (0.14, -2.50),
    (0.14, -32.50),
    (0.14, -42.40),
    (5.40, -55.09),
    (18.09, -60.35),
    (30.78, -55.09),
    (36.05, -42.40),
    (36.05, -25.00),
    (42.75, -10.75),
    (57.00, -3.25),
    (75.00, 1.25),
    (87.75, 12.50),
    (90.66, 38.00),
    (88.64, 65.00),
    (90.66, 92.00),
    (88.64, 113.00),
    (75.00, 115.58),
    (52.50, 115.58),
    (32.00, 115.58),
    (13.54, 115.58),
    (-16.67, 115.58),
    (-46.88, 115.58),
    (-64.50, 115.58),
    (-87.45, 115.55),
    (-99.50, 110.57),
    (-104.48, 98.52),
    (-99.50, 86.48),
    (-87.45, 81.50),
    (-64.50, 81.50),
    (-46.50, 85.25),
    (-34.06, 102.50),
    (-34.06, 132.50),
    (-34.06, 168.50),
    (-29.05, 180.59),
    (-16.96, 185.60),
    (-4.88, 180.59),
]

# Shared with core.js PRO_BOOST_PADS
BOOST_PADS = [
    {'id': 'bp_start', 'x': 0.14, 'y': 0.0, 'z': 84.0, 'yaw': 0.0, 'color': (0.05, 0.92, 1.0)},
    {'id': 'bp_scurve', 'x': 64.0, 'y': 0.0, 'z': -1.2, 'yaw': 1.33, 'color': (0.05, 0.92, 1.0)},
    {'id': 'bp_east', 'x': 94.8, 'y': 0.0, 'z': 22.0, 'yaw': math.pi, 'color': (1.0, 0.72, 0.10)},
    {'id': 'bp_climb', 'x': 46.0, 'y': 0.0, 'z': 115.58, 'yaw': -math.pi * 0.5, 'color': (0.05, 0.92, 1.0)},
    {'id': 'bp_flyover', 'x': -16.5, 'y': 8.80, 'z': 115.58, 'yaw': -math.pi * 0.5, 'color': (0.98, 0.25, 0.92)},
    {'id': 'bp_return', 'x': -39.6, 'y': 0.0, 'z': 127.0, 'yaw': math.pi, 'color': (1.0, 0.72, 0.10)},
]

# Shared with core.js PRO_STUNT_RAMPS (outer-lane optional jump wedges; inner lane flat!)
STUNT_RAMPS = [
    {'x0': 92.2, 'x1': 98.2, 'z0': 32.0, 'z1': 52.0, 'peak': 2.65, 'dir': 1},
    {'x0': -42.6, 'x1': -36.6, 'z0': 136.0, 'z1': 154.0, 'peak': 2.40, 'dir': 1},
]


def arch_bridge_y(z):
    if z < -4.0 or z > 72.0:
        return 0.0
    for i in range(11):
        if ARCH_KZ[i] <= z <= ARCH_KZ[i + 1]:
            u = (z - ARCH_KZ[i]) / (ARCH_KZ[i + 1] - ARCH_KZ[i])
            return ARCH_KY[i] + u * (ARCH_KY[i + 1] - ARCH_KY[i])
    return 0.0


def w2b(x, y, z):
    """Convert KIYI Y-up world (x, y, z) to Blender Z-up (x, -z, y) for export_yup=True."""
    return (float(x), float(-z), float(y))


def ortho_basis(n):
    up = mathutils.Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else mathutils.Vector((1.0, 0.0, 0.0))
    t = up.cross(n).normalized()
    return t, n.cross(t).normalized()


class WorldBuilder:
    """Ergonomic Blender 5.2 bmesh builder operating directly in KIYI Y-up coordinates."""

    def __init__(self, name, material):
        self.name = name
        self.material = material
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new('Col')
        self.uv_layer = self.bm.loops.layers.uv.new('UVMap')

    def quad(self, pts, rgb, mat_code, uvs=None, smooth=False, flip=False):
        bpts = [w2b(*p) for p in (reversed(pts) if flip else pts)]
        vs = [self.bm.verts.new(p) for p in bpts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.smooth = smooth
        if uvs is None:
            uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        elif flip:
            uvs = list(reversed(uvs))
        rgba = (rgb[0], rgb[1], rgb[2], mat_code)
        for loop, uv in zip(f.loops, uvs):
            loop[self.col_layer] = rgba
            loop[self.uv_layer].uv = uv
        return f

    def tri(self, pts, rgb, mat_code, uvs=None, smooth=False):
        vs = [self.bm.verts.new(w2b(*p)) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.smooth = smooth
        if uvs is None:
            uvs = [(0.0, 0.0), (1.0, 0.0), (0.5, 1.0)]
        rgba = (rgb[0], rgb[1], rgb[2], mat_code)
        for loop, uv in zip(f.loops, uvs):
            loop[self.col_layer] = rgba
            loop[self.uv_layer].uv = uv
        return f

    def plane_y(self, cx, y, cz, w, d, rgb, mat_code, yaw=0.0):
        hw, hd = w * 0.5, d * 0.5
        cs, sn = math.cos(yaw), math.sin(yaw)

        def rot(lx, lz):
            return (cx + lx * cs + lz * sn, y, cz - lx * sn + lz * cs)

        # CCW from above (+Y normal)
        self.quad([rot(-hw, -hd), rot(-hw, hd), rot(hw, hd), rot(hw, -hd)], rgb, mat_code)

    def box(self, cx, cy, cz, w, h, d, rgb, mat_code, yaw=0.0, uv_rect=None,
            roof_rgb=None, roof_mat=None, skip_bottom=True):
        """World Y-up box centered at (cx, cy, cz) with size (w=X, h=Y, d=Z)."""
        hw, hh, hd = w * 0.5, h * 0.5, d * 0.5
        cs, sn = math.cos(yaw), math.sin(yaw)

        def pt(lx, ly, lz):
            return (cx + lx * cs + lz * sn, cy + ly, cz - lx * sn + lz * cs)

        u0, v0, u1, v1 = uv_rect if uv_rect else (0.0, 0.0, 1.0, 1.0)
        uv_side = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        side_rgb = rgb
        dark_rgb = (rgb[0] * 0.86, rgb[1] * 0.87, rgb[2] * 0.90)
        # -Z (north), +Z (south), -X (west), +X (east)
        self.quad([pt(hw, -hh, -hd), pt(-hw, -hh, -hd), pt(-hw, hh, -hd), pt(hw, hh, -hd)], side_rgb, mat_code, uv_side)
        self.quad([pt(-hw, -hh, hd), pt(hw, -hh, hd), pt(hw, hh, hd), pt(-hw, hh, hd)], side_rgb, mat_code, uv_side)
        self.quad([pt(-hw, -hh, -hd), pt(-hw, -hh, hd), pt(-hw, hh, hd), pt(-hw, hh, -hd)], dark_rgb, mat_code, uv_side)
        self.quad([pt(hw, -hh, hd), pt(hw, -hh, -hd), pt(hw, hh, -hd), pt(hw, hh, hd)], dark_rgb, mat_code, uv_side)
        # Top (+Y)
        r_rgb = roof_rgb if roof_rgb is not None else rgb
        r_mat = roof_mat if roof_mat is not None else mat_code
        self.quad([pt(-hw, hh, -hd), pt(-hw, hh, hd), pt(hw, hh, hd), pt(hw, hh, -hd)], r_rgb, r_mat)
        if not skip_bottom:
            self.quad([pt(-hw, -hh, hd), pt(-hw, -hh, -hd), pt(hw, -hh, -hd), pt(hw, -hh, hd)], dark_rgb, mat_code)

    def cylinder(self, p0, p1, r0, r1, segs, rgb, mat_code, cap0=False, cap1=False, smooth=True):
        v0 = mathutils.Vector(w2b(*p0))
        v1 = mathutils.Vector(w2b(*p1))
        axis = v1 - v0
        if axis.length < 1e-5:
            return
        d = axis.normalized()
        tx, ty = ortho_basis(d)
        ring0, ring1 = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            off = tx * math.cos(a) + ty * math.sin(a)
            ring0.append(v0 + off * r0)
            ring1.append(v1 + off * r1)
        rgba = (rgb[0], rgb[1], rgb[2], mat_code)
        for i in range(segs):
            ni = (i + 1) % segs
            vs = [self.bm.verts.new(tuple(p)) for p in (ring0[i], ring0[ni], ring1[ni], ring1[i])]
            try:
                f = self.bm.faces.new(vs)
                f.smooth = smooth
                for loop in f.loops:
                    loop[self.col_layer] = rgba
            except ValueError:
                pass
            if cap0:
                cvs = [self.bm.verts.new(tuple(p)) for p in (v0, ring0[ni], ring0[i])]
                try:
                    cf = self.bm.faces.new(cvs)
                    for loop in cf.loops:
                        loop[self.col_layer] = rgba
                except ValueError:
                    pass
            if cap1:
                cvs = [self.bm.verts.new(tuple(p)) for p in (v1, ring1[i], ring1[ni])]
                try:
                    cf = self.bm.faces.new(cvs)
                    for loop in cf.loops:
                        loop[self.col_layer] = rgba
                except ValueError:
                    pass

    def tree(self, cx, y, cz, height=9.5, radius=3.0, tone=0):
        self.cylinder((cx, y, cz), (cx, y + height * 0.45, cz), 0.34, 0.20, 6, (0.20, 0.16, 0.13), MC_FOLIAGE, cap1=True)
        pal = [(0.08, 0.24, 0.17), (0.06, 0.21, 0.19), (0.10, 0.27, 0.16)]
        base_c = pal[tone % len(pal)]
        for tier in range(3):
            ty0 = y + height * (0.30 + tier * 0.22)
            ty1 = ty0 + height * (0.36 - tier * 0.05)
            tr = radius * (1.0 - tier * 0.26)
            col = (base_c[0] * (0.85 + tier * 0.16), base_c[1] * (0.85 + tier * 0.16), base_c[2] * (0.88 + tier * 0.14))
            self.cylinder((cx, ty0, cz), (cx, ty1, cz), tr, 0.08, 6, col, MC_FOLIAGE, cap0=True, smooth=False)

    def build_object(self):
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        mesh.materials.append(self.material)
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def build_smooth_centerline():
    """Return dense closed list of (x, y, z, kind) matching exact core.js physics."""
    pts = []

    def add_line(p0, p1, step=7.0, y_fn=None, kind='flat'):
        x0, z0 = p0
        x1, z1 = p1
        dist = math.hypot(x1 - x0, z1 - z0)
        n = max(1, math.ceil(dist / step))
        for k in range(n):
            u = k / n
            x = x0 + (x1 - x0) * u
            z = z0 + (z1 - z0) * u
            y = y_fn(x, z) if y_fn else 0.0
            pts.append((x, y, z, kind))

    def add_arc(cx, cz, r, a0, a1, steps, kind='curve'):
        for k in range(steps):
            u = k / steps
            a = a0 + (a1 - a0) * u
            pts.append((cx + math.cos(a) * r, 0.0, cz + math.sin(a) * r, kind))

    # 1. Start straight heading north (-Z) from z=168.5 -> z=72.0 (under overpass at z=115.58)
    add_line((0.14, 168.50), (0.14, 130.0), step=8.0, kind='start')
    add_line((0.14, 130.0), (0.14, 100.0), step=7.5, kind='underpass')
    add_line((0.14, 100.0), (0.14, 72.0), step=7.0, kind='flat')

    # 2. Exact dual-arch suspension bridge heading north (-Z): z = 72 -> -4
    for z in reversed(ARCH_KZ[1:]):
        pts.append((0.14, arch_bridge_y(z), z, 'bridge'))
    pts.append((0.14, 0.0, -4.0, 'flat'))

    # 3. Straight into North Hairpin: z = -10 -> -42.4
    add_line((0.14, -10.0), (0.14, -42.40), step=8.0, kind='flat')

    # 4. North Hairpin (exact 180 deg clockwise arc centered at (18.095, -42.40), r=17.955)
    add_arc(18.095, -42.40, 17.955, math.pi, 2.0 * math.pi, 14, kind='hairpin')

    # 5. Straight south -> flowing S-curve to East Straight
    add_line((36.05, -42.40), (36.05, -25.00), step=6.0, kind='flat')
    s_ctrl = [
        (36.05, -25.00),
        (42.75, -10.75),
        (57.00, -3.25),
        (75.00, 1.25),
        (87.75, 12.50),
        (90.66, 26.00),
    ]
    for i in range(len(s_ctrl) - 1):
        p0 = s_ctrl[max(0, i - 1)]
        p1 = s_ctrl[i]
        p2 = s_ctrl[i + 1]
        p3 = s_ctrl[min(len(s_ctrl) - 1, i + 2)]
        sub = 4
        for k in range(sub):
            t = k / sub
            t2, t3 = t * t, t * t * t
            cx = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            cz = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            pts.append((cx, 0.0, cz, 'curve'))

    # 6. Long East Power Straight heading south (+Z)
    add_line((90.66, 26.00), (89.65, 102.00), step=8.5, kind='east')

    # 7. Turn 5 smooth corner into Overpass Approach (z=115.58, heading west -X)
    add_arc(75.65, 101.58, 14.0, 0.0, math.pi * 0.5, 8, kind='curve')
    add_line((75.65, 115.58), (32.00, 115.58), step=7.5, kind='flat')

    # 8. Signature Overpass Flyover (EXACT core.js formulas!)
    add_line((32.00, 115.58), (13.54, 115.58), step=4.6,
             y_fn=lambda x, _z: (32.0 - x) / 18.46 * 8.75, kind='flyover_ramp')
    add_line((13.54, 115.58), (-46.88, 115.58), step=6.0,
             y_fn=lambda _x, _z: 8.80, kind='flyover')
    add_line((-46.88, 115.58), (-62.70, 115.58), step=4.0,
             y_fn=lambda x, _z: (x + 62.70) / 15.82 * 8.90, kind='flyover_ramp')

    # 9. Approach into West Carousel Hairpin
    add_line((-62.70, 115.58), (-87.45, 115.55), step=6.2, kind='flat')
    add_arc(-87.45, 98.525, 17.025, math.pi * 0.5, math.pi * 1.5, 14, kind='hairpin')

    # 10. Exit carousel -> Return chicane into underpass straight (x=-34.06)
    add_line((-87.45, 81.50), (-58.00, 81.50), step=7.0, kind='flat')
    r_ctrl = [(-58.00, 81.50), (-46.50, 85.25), (-37.50, 93.20), (-34.06, 102.50)]
    for i in range(len(r_ctrl) - 1):
        add_line(r_ctrl[i], r_ctrl[i + 1], step=5.0, kind='curve')

    # 11. Return straight heading south (+Z) UNDER overpass at z=115.58
    add_line((-34.06, 102.50), (-34.06, 130.00), step=7.0, kind='underpass')
    add_line((-34.06, 130.00), (-34.06, 168.50), step=7.5, kind='flat')

    # 12. Final Bowl Hairpin (exact 180 deg counterclockwise arc centered at (-16.96, 168.50), r=17.10)
    add_arc(-16.96, 168.50, 17.10, math.pi, 0.0, 14, kind='hairpin')

    # Deduplicate near-identical consecutive samples
    clean = []
    for p in pts:
        if not clean or math.hypot(p[0] - clean[-1][0], p[2] - clean[-1][2]) > 0.6 or abs(p[1] - clean[-1][1]) > 0.15:
            clean.append(p)
    if len(clean) > 2 and math.hypot(clean[0][0] - clean[-1][0], clean[0][2] - clean[-1][2]) < 0.6:
        clean.pop()
    return clean


def add_track_ribbon(b, pts):
    """Build wet night asphalt deck, thick bridge/overpass soffit, kerbs, centerlines,
    and continuous neon-capped motorsport Armco barriers."""
    n = len(pts)
    hw = 10.7  # exact 21.4 m width matching core.js
    kerb_w = 1.05
    bar_off = 12.15  # aligns snugly with clampToTrack hard wall (~12.2 m)

    tangents = []
    rights = []
    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_next = pts[(i + 1) % n]
        tx = p_next[0] - p_prev[0]
        tz = p_next[2] - p_prev[2]
        ln = math.hypot(tx, tz) or 1.0
        tx /= ln
        tz /= ln
        tangents.append((tx, tz))
        # Right vector for heading (tx, tz) in Y-up: (-tz, tx)
        rights.append((-tz, tx))

    for i in range(n):
        ni = (i + 1) % n
        x0, y0, z0, k0 = pts[i]
        x1, y1, z1, _k1 = pts[ni]
        rx0, rz0 = rights[i]
        rx1, rz1 = rights[ni]

        elev = (y0 > 0.08 or y1 > 0.08)
        seg_kind = k0

        def edge(x, y, z, rx, rz, s, dy=0.0):
            return (x + rx * s, y + dy, z + rz * s)

        # Wet night asphalt top surface (+Y up normal; MC_ASPHALT triggers puddle shader!)
        asph_col = (0.145, 0.162, 0.195) if not elev else (0.165, 0.184, 0.220)
        b.quad([
            edge(x0, y0, z0, rx0, rz0, -hw),
            edge(x0, y0, z0, rx0, rz0, hw),
            edge(x1, y1, z1, rx1, rz1, hw),
            edge(x1, y1, z1, rx1, rz1, -hw),
        ], asph_col, MC_ASPHALT)

        # Crisp white racing edge lines (+0.045 m, +Y up normal)
        for side in (-1.0, 1.0):
            e_in = side * (hw - 0.62)
            e_out = side * (hw - 0.30)
            a, c = (e_in, e_out) if side > 0 else (e_out, e_in)
            b.quad([
                edge(x0, y0, z0, rx0, rz0, a, 0.045),
                edge(x0, y0, z0, rx0, rz0, c, 0.045),
                edge(x1, y1, z1, rx1, rz1, c, 0.045),
                edge(x1, y1, z1, rx1, rz1, a, 0.045),
            ], (0.86, 0.90, 0.96), MC_CONCRETE)

        # Dashed glowing-amber/warm-white racing centerline (+Y up normal)
        if i % 2 == 0 and seg_kind != 'start':
            c_col = (0.96, 0.72, 0.16) if elev else (0.78, 0.82, 0.88)
            b.quad([
                edge(x0, y0, z0, rx0, rz0, -0.14, 0.048),
                edge(x0, y0, z0, rx0, rz0, 0.14, 0.048),
                edge(x1, y1, z1, rx1, rz1, 0.14, 0.048),
                edge(x1, y1, z1, rx1, rz1, -0.14, 0.048),
            ], c_col, MC_CONCRETE)

        # Alternating Red/White motorsport apex kerbs (+0.075 m, +Y up normal)
        is_red = (i % 2 == 0)
        k_col = (0.86, 0.09, 0.14) if is_red else (0.92, 0.94, 0.97)
        for side in (-1.0, 1.0):
            if seg_kind in ('curve', 'hairpin', 'bridge', 'flyover', 'flyover_ramp') or is_red:
                a = side * hw
                c = side * (hw + kerb_w)
                if side < 0:
                    a, c = c, a
                b.quad([
                    edge(x0, y0, z0, rx0, rz0, a, 0.075),
                    edge(x0, y0, z0, rx0, rz0, c, 0.075),
                    edge(x1, y1, z1, rx1, rz1, c, 0.075),
                    edge(x1, y1, z1, rx1, rz1, a, 0.075),
                ], k_col, MC_CONCRETE)

        # Elevated deck solid structural steel-concrete girder + soffit
        if elev:
            thick = 0.78
            side_w = hw + kerb_w + 0.2
            b.quad([
                edge(x0, y0, z0, rx0, rz0, -side_w, -thick),
                edge(x1, y1, z1, rx1, rz1, -side_w, -thick),
                edge(x1, y1, z1, rx1, rz1, side_w, -thick),
                edge(x0, y0, z0, rx0, rz0, side_w, -thick),
            ], (0.14, 0.17, 0.23), MC_METAL)
            for side in (-1.0, 1.0):
                so = side * side_w
                q = [
                    edge(x0, y0, z0, rx0, rz0, so, -thick),
                    edge(x1, y1, z1, rx1, rz1, so, -thick),
                    edge(x1, y1, z1, rx1, rz1, so, 0.08),
                    edge(x0, y0, z0, rx0, rz0, so, 0.08),
                ]
                b.quad(q, (0.20, 0.24, 0.31), MC_METAL, flip=(side < 0))
                # Underside neon fascia line for breathtaking night flyover look!
                glow_c = (0.08, 0.88, 1.0) if seg_kind == 'bridge' else (0.98, 0.24, 0.78)
                gq = [
                    edge(x0, y0, z0, rx0, rz0, so + side * 0.06, -0.44),
                    edge(x1, y1, z1, rx1, rz1, so + side * 0.06, -0.44),
                    edge(x1, y1, z1, rx1, rz1, so + side * 0.06, -0.22),
                    edge(x0, y0, z0, rx0, rz0, so + side * 0.06, -0.22),
                ]
                b.quad(gq, glow_c, MC_EMISSIVE, flip=(side < 0))

        # Continuous low sleek safety barrier wall + glowing neon cap rail
        bo = (hw + kerb_w + 0.12) if elev else bar_off
        bh = 1.12 if elev else 0.98
        for side in (-1.0, 1.0):
            w_in = side * bo
            w_out = side * (bo + 0.38)
            wall_col = (0.20, 0.24, 0.30) if (i % 2 == 0) else (0.27, 0.31, 0.38)
            # Inner vertical barrier face (faces the track)
            b.quad([
                edge(x0, y0, z0, rx0, rz0, w_in, 0.0),
                edge(x1, y1, z1, rx1, rz1, w_in, 0.0),
                edge(x1, y1, z1, rx1, rz1, w_in, bh),
                edge(x0, y0, z0, rx0, rz0, w_in, bh),
            ], wall_col, MC_METAL, flip=(side > 0))
            # Outer vertical barrier face
            b.quad([
                edge(x0, y0, z0, rx0, rz0, w_out, 0.0),
                edge(x1, y1, z1, rx1, rz1, w_out, 0.0),
                edge(x1, y1, z1, rx1, rz1, w_out, bh),
                edge(x0, y0, z0, rx0, rz0, w_out, bh),
            ], (0.14, 0.17, 0.22), MC_CONCRETE, flip=(side < 0))
            # Top cap + emissive neon guide ribbon (+Y up normal)
            is_lit_rail = seg_kind in ('hairpin', 'bridge', 'flyover', 'flyover_ramp', 'start') or (i % 3 == 0)
            if is_lit_rail:
                if seg_kind == 'hairpin':
                    rc = (1.0, 0.68, 0.08)
                elif seg_kind in ('flyover', 'flyover_ramp'):
                    rc = (0.98, 0.22, 0.72)
                elif seg_kind == 'start':
                    rc = (0.10, 0.95, 1.0)
                else:
                    rc = (0.08, 0.85, 1.0)
                rmat = MC_EMISSIVE
            else:
                rc = (0.36, 0.41, 0.48)
                rmat = MC_METAL
            a, c = (w_in, w_out) if side > 0 else (w_out, w_in)
            b.quad([
                edge(x0, y0, z0, rx0, rz0, a, bh),
                edge(x0, y0, z0, rx0, rz0, c, bh),
                edge(x1, y1, z1, rx1, rz1, c, bh),
                edge(x1, y1, z1, rx1, rz1, a, bh),
            ], rc, rmat)
            # Subtle inner reflective LED line so night edges read effortlessly on small phone screens!
            if seg_kind in ('hairpin', 'curve', 'bridge', 'flyover', 'start'):
                b.quad([
                    edge(x0, y0, z0, rx0, rz0, w_in - side * 0.04, bh - 0.18),
                    edge(x1, y1, z1, rx1, rz1, w_in - side * 0.04, bh - 0.18),
                    edge(x1, y1, z1, rx1, rz1, w_in - side * 0.04, bh - 0.02),
                    edge(x0, y0, z0, rx0, rz0, w_in - side * 0.04, bh - 0.02),
                ], rc, MC_EMISSIVE, flip=(side > 0))

        # Trackside curved stadium light poles (skip underpass & cramped overlaps)
        if i % 5 == 0 and seg_kind not in ('underpass', 'flyover_ramp', 'start'):
            side = 1.0 if ((i // 5) % 2 == 0) else -1.0
            po = bo + 1.15
            px, pz = x0 + rx0 * side * po, z0 + rz0 * side * po
            py = y0
            pole_h = 10.2
            b.cylinder((px, py, pz), (px, py + pole_h, pz), 0.24, 0.14, 6, (0.28, 0.33, 0.40), MC_METAL, cap1=True)
            arm_x = px - rx0 * side * 3.4
            arm_z = pz - rz0 * side * 3.4
            b.cylinder((px, py + pole_h - 0.2, pz), (arm_x, py + pole_h + 0.5, arm_z), 0.13, 0.09, 5, (0.30, 0.35, 0.42), MC_METAL)
            l_col = (0.94, 0.97, 1.0) if (i % 10 == 0) else (1.0, 0.88, 0.68)
            b.box(arm_x, py + pole_h + 0.32, arm_z, 1.45, 0.22, 0.62, l_col, MC_EMISSIVE, yaw=math.atan2(tangents[i][0], -tangents[i][1]))


def add_suspension_bridge_arches(b):
    """Monumental twin sweeping parabolic steel arches framing the 8.27 m north bridge."""
    z_start, z_end = 70.0, -2.0
    cx = 0.14
    span_z = z_start - z_end
    segs = 18
    for side in (-1.0, 1.0):
        ax = cx + side * 12.25
        prev = None
        for k in range(segs + 1):
            u = k / segs
            z = z_start - span_z * u
            deck_y = arch_bridge_y(z)
            arch_y = deck_y + math.sin(u * math.pi) * 14.5
            cur = (ax, arch_y, z)
            if prev is not None:
                b.cylinder(prev, cur, 0.62, 0.62, 6, (0.24, 0.30, 0.38), MC_METAL)
                # Glowing electric cyan inner arch ribbon
                p_in0 = (prev[0] - side * 0.56, prev[1] - 0.15, prev[2])
                p_in1 = (cur[0] - side * 0.56, cur[1] - 0.15, cur[2])
                b.cylinder(p_in0, p_in1, 0.16, 0.16, 4, (0.08, 0.94, 1.0), MC_EMISSIVE)
            # Vertical mirror-chrome suspender cables
            if 1 <= k <= segs - 1 and k % 2 == 0:
                b.cylinder((ax, deck_y + 0.6, z), (ax, arch_y - 0.3, z), 0.10, 0.10, 4, (0.85, 0.90, 0.96), MC_CHROME)
            prev = cur
    # Overhead steel cross-bracing between twin arches
    for u in (0.28, 0.42, 0.50, 0.58, 0.72):
        z = z_start - span_z * u
        y = arch_bridge_y(z) + math.sin(u * math.pi) * 14.5
        b.cylinder((cx - 12.25, y, z), (cx + 12.25, y, z), 0.36, 0.36, 6, (0.26, 0.32, 0.40), MC_METAL)
        b.box(cx, y - 0.42, z, 8.0, 0.18, 0.28, (1.0, 0.74, 0.16), MC_EMISSIVE)

    # Solid support piers under bridge deck
    for pz in (58.0, 44.0, 24.0, 10.0):
        dy = arch_bridge_y(pz)
        if dy > 1.5:
            for side in (-9.6, 9.6):
                b.box(cx + side, (dy - 0.75) * 0.5, pz, 1.9, dy - 0.75, 2.2, (0.20, 0.24, 0.30), MC_CONCRETE)


def add_overpass_piers_and_ribs(b):
    """Sleek support piers positioned OUTSIDE both lower roads + neon tunnel ribs."""
    y_deck = 8.80
    cz = 115.58
    # Lower roads: start straight x in [-10.56, 10.84], return straight x in [-44.76, -23.36]
    # Place piers strictly clear of both lower road decks!
    for px in (13.0, -17.0, -46.6):
        for dz in (-10.2, 10.2):
            b.box(px, (y_deck - 0.78) * 0.5, cz + dz, 2.0, y_deck - 0.78, 2.0, (0.22, 0.26, 0.32), MC_CONCRETE)
        b.box(px, y_deck - 1.15, cz, 2.1, 0.85, 22.4, (0.18, 0.22, 0.28), MC_METAL)

    # Dramatic glowing horizon portal arches framing the high overpass deck
    for k, rx in enumerate((10.0, -3.5, -16.5, -29.5, -42.5)):
        neon = (0.08, 0.94, 1.0) if k % 2 == 0 else (1.0, 0.22, 0.78)
        for dz in (-11.75, 11.75):
            b.box(rx, y_deck + 3.4, cz + dz, 0.58, 6.8, 0.58, (0.18, 0.22, 0.28), MC_METAL)
            b.box(rx, y_deck + 3.6, cz + dz * 0.96, 0.24, 6.0, 0.20, neon, MC_EMISSIVE)
        b.box(rx, y_deck + 6.9, cz, 0.65, 0.65, 24.1, (0.16, 0.20, 0.26), MC_METAL)
        b.box(rx, y_deck + 6.45, cz, 0.24, 0.22, 22.8, neon, MC_EMISSIVE)

    # Ramp solid side walls/abutments so entry/exit ramps feel monumental, not floating
    for x in (28.0, 22.0, 16.5):
        ry = (32.0 - x) / 18.46 * 8.75
        if ry > 1.2:
            for dz in (-9.6, 9.6):
                b.box(x, (ry - 0.75) * 0.5, cz + dz, 1.6, ry - 0.75, 1.8, (0.20, 0.24, 0.30), MC_CONCRETE)
    for x in (-50.5, -55.5, -59.5):
        ry = (x + 62.70) / 15.82 * 8.90
        if ry > 1.2:
            for dz in (-9.6, 9.6):
                b.box(x, (ry - 0.75) * 0.5, cz + dz, 1.6, ry - 0.75, 1.8, (0.20, 0.24, 0.30), MC_CONCRETE)


def add_start_finish_complex(b):
    """Monumental Start/Finish Gantry (outside 21.4 m road!) + Checkered Line + 6-Car Illuminated Grid."""
    cx = 0.14
    z_line = 140.0
    # Crisp 2-row checkered start/finish strip spanning full road width
    sq = 1.25
    cols = 16
    x_start = cx - cols * sq * 0.5
    for r in range(2):
        for c in range(cols):
            is_w = (r + c) % 2 == 0
            b.plane_y(x_start + (c + 0.5) * sq, 0.06, z_line - 0.625 + r * sq,
                      sq - 0.02, sq - 0.02, (0.95, 0.97, 1.0) if is_w else (0.05, 0.07, 0.10), MC_CONCRETE)

    # 6 staggered illuminated motorsport start grid boxes (P1..P6)
    # Row 1: (-3.8, 146) [P1 Pole], (3.8, 146) [P4]
    # Row 2: (-3.8, 154) [P3],      (3.8, 154) [P2 Outside — matches GRID_SLOTS[1]!]
    # Row 3: (-3.8, 162) [P5],      (3.8, 162) [P6]
    slots = [
        (-3.8, 146.0, (0.10, 0.96, 1.0)),
        (3.8, 154.0, (1.0, 0.72, 0.12)),
        (-3.8, 154.0, (0.85, 0.90, 0.96)),
        (3.8, 146.0, (0.85, 0.90, 0.96)),
        (-3.8, 162.0, (0.76, 0.82, 0.90)),
        (3.8, 162.0, (0.76, 0.82, 0.90)),
    ]
    for sx, sz, accent in slots:
        is_front_p12 = accent[0] < 0.2 or accent[2] < 0.2
        mat = MC_EMISSIVE if is_front_p12 else MC_CONCRETE
        # Front stop bar (-Z is forward!)
        b.plane_y(sx, 0.062, sz - 2.65, 3.0, 0.28, accent, mat)
        # Left & right side brackets
        for side in (-1.42, 1.42):
            b.plane_y(sx + side, 0.062, sz - 1.55, 0.20, 2.2, accent, mat)

    # Full-span steel truss gantry towers placed strictly outside road barriers (x = +-13.4 m)
    for side in (-1.0, 1.0):
        tx = cx + side * 13.4
        b.box(tx, 5.2, z_line, 1.4, 10.4, 1.6, (0.15, 0.19, 0.26), MC_METAL)
        b.box(tx - side * 0.74, 5.2, z_line, 0.18, 9.2, 0.24, (0.08, 0.94, 1.0), MC_EMISSIVE)
        b.box(tx, 10.7, z_line, 1.8, 0.6, 2.0, (0.98, 0.24, 0.78), MC_EMISSIVE)

    # Overhead truss housing + double-sided KIYI // 02 Midnight Horizon Grand Prix banner (proud by 0.30 m!)
    bw, bh, by = 24.4, 3.1, 8.9
    b.box(cx, by, z_line, 27.6, bh + 0.55, 1.2, (0.10, 0.13, 0.18), MC_CARBON)
    u0, v0, u1, v1 = 0.505, 0.01, 0.995, 0.24
    # Facing oncoming grid (+Z side) and facing return (-Z side)
    b.quad([
        (cx - bw * 0.5, by - bh * 0.5, z_line + 0.90),
        (cx + bw * 0.5, by - bh * 0.5, z_line + 0.90),
        (cx + bw * 0.5, by + bh * 0.5, z_line + 0.90),
        (cx - bw * 0.5, by + bh * 0.5, z_line + 0.90),
    ], (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    b.quad([
        (cx + bw * 0.5, by - bh * 0.5, z_line - 0.90),
        (cx - bw * 0.5, by - bh * 0.5, z_line - 0.90),
        (cx - bw * 0.5, by + bh * 0.5, z_line - 0.90),
        (cx + bw * 0.5, by + bh * 0.5, z_line - 0.90),
    ], (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    # 5 iconic F1 start signal light pods hanging below the gantry (visible from grid!)
    for li in (-5.6, -2.8, 0.0, 2.8, 5.6):
        b.box(cx + li, 6.72, z_line + 0.55, 1.15, 0.85, 0.52, (0.08, 0.10, 0.14), MC_CARBON)
        b.box(cx + li, 6.72, z_line + 0.88, 0.72, 0.44, 0.14, (1.0, 0.14, 0.10), MC_EMISSIVE)


def add_boost_pads(b):
    """6 flush-mounted glowing cyan/amber/magenta Speed & Nitro Boost Pads with V-chevrons."""
    for bp in BOOST_PADS:
        cx, y, cz, yaw, col = bp['x'], bp['y'], bp['z'], bp['yaw'], bp['color']
        cs, sn = math.cos(yaw), math.sin(yaw)

        def rot(lx, lz, dy, _cx=cx, _y=y, _cz=cz, _cs=cs, _sn=sn):
            return (_cx + lx * _cs + lz * _sn, _y + dy, _cz - lx * _sn + lz * _cs)

        # Dark carbon recessed pad frame
        b.plane_y(cx, y + 0.055, cz, 5.4, 9.8, (0.07, 0.10, 0.14), MC_CARBON, yaw=yaw)
        # Side neon rails
        for side in (-2.52, 2.52):
            b.quad([
                rot(side - 0.18, -4.8, 0.082),
                rot(side - 0.18, 4.8, 0.082),
                rot(side + 0.18, 4.8, 0.082),
                rot(side + 0.18, -4.8, 0.082),
            ], col, MC_EMISSIVE)
        # 4 forward-pointing glowing V-chevrons (-Z in local space is forward!)
        for kz in (3.1, 1.0, -1.1, -3.2):
            tip = rot(0.0, kz - 1.15, 0.09)
            tip_b = rot(0.0, kz - 0.25, 0.09)
            l_f = rot(-2.05, kz + 0.35, 0.09)
            l_b = rot(-2.05, kz + 1.15, 0.09)
            r_f = rot(2.05, kz + 0.35, 0.09)
            r_b = rot(2.05, kz + 1.15, 0.09)
            b.quad([l_f, l_b, tip_b, tip], col, MC_EMISSIVE)
            b.quad([tip, tip_b, r_b, r_f], col, MC_EMISSIVE)


def add_stunt_ramps(b):
    """2 sleek optional outer-lane illuminated jump ramps matching exact core.js slopes."""
    for sr in STUNT_RAMPS:
        x0, x1, z0, z1, peak = sr['x0'], sr['x1'], sr['z0'], sr['z1'], sr['peak']
        cx = (x0 + x1) * 0.5
        w = x1 - x0
        # Sloped top deck rising along +Z from z0 (y=0.02) to z1 (y=peak)
        b.quad([
            (x0, 0.03, z0), (x0, peak, z1), (x1, peak, z1), (x1, 0.03, z0)
        ], (0.17, 0.20, 0.25), MC_METAL)
        # Glowing amber launch strips along deck
        for u in (0.18, 0.42, 0.66, 0.88):
            za = z0 + (z1 - z0) * u
            zb = z0 + (z1 - z0) * (u + 0.07)
            ya = 0.07 + peak * u
            yb = 0.07 + peak * (u + 0.07)
            sc = (0.08, 0.96, 1.0) if u > 0.80 else (1.0, 0.78, 0.12)
            b.quad([
                (x0 + 0.45, ya, za), (x0 + 0.45, yb, zb), (x1 - 0.45, yb, zb), (x1 - 0.45, ya, za)
            ], sc, MC_EMISSIVE)
        # Solid steel side skirts (triangles) + neon edge strips
        b.tri([(x0, 0.0, z0), (x0, 0.0, z1), (x0, peak, z1)], (0.15, 0.18, 0.24), MC_METAL)
        b.tri([(x1, 0.0, z0), (x1, peak, z1), (x1, 0.0, z1)], (0.15, 0.18, 0.24), MC_METAL)
        for sx in (x0, x1):
            b.cylinder((sx, 0.12, z0), (sx, peak + 0.12, z1), 0.14, 0.14, 4, (1.0, 0.68, 0.10), MC_EMISSIVE)
        # Vertical back wall at launch lip z1
        b.quad([
            (x0, 0.0, z1), (x1, 0.0, z1), (x1, peak, z1), (x0, peak, z1)
        ], (0.12, 0.15, 0.20), MC_CARBON)
        b.box(cx, peak - 0.20, z1 + 0.08, w - 0.4, 0.24, 0.12, (0.08, 0.96, 1.0), MC_EMISSIVE)


def add_chevron_boards(b):
    """High-visibility glowing corner arrow boards (>>>) at all major hairpins & curves."""
    def place_chevron(x, z, yaw, col=(1.0, 0.72, 0.08)):
        cs, sn = math.cos(yaw), math.sin(yaw)

        def pt(lx, ly, lz):
            return (x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs)

        # Twin steel posts + dark backing board
        for px in (-2.0, 2.0):
            p0 = pt(px, 0.0, 0.0)
            p1 = pt(px, 3.8, 0.0)
            b.cylinder(p0, p1, 0.12, 0.10, 4, (0.26, 0.30, 0.36), MC_METAL)
        b.box(x, 2.55, z, 5.2, 2.1, 0.32, (0.08, 0.10, 0.15), MC_CARBON, yaw=yaw)
        # 2 bright glowing arrow chevrons pointing right (+X local) on front (+Z local)
        for ox in (-1.2, 1.1):
            t_mid = pt(ox + 0.85, 2.55, 0.36)
            t_in = pt(ox + 0.15, 2.55, 0.36)
            top_l = pt(ox - 0.65, 3.30, 0.36)
            top_r = pt(ox + 0.05, 3.30, 0.36)
            bot_l = pt(ox - 0.65, 1.80, 0.36)
            bot_r = pt(ox + 0.05, 1.80, 0.36)
            b.quad([top_l, t_in, t_mid, top_r], col, MC_EMISSIVE)
            b.quad([bot_l, bot_r, t_mid, t_in], col, MC_EMISSIVE)

    # North Hairpin outer wall (center 18.095, -42.40, outer r ~ 31.8)
    for deg in (200, 235, 270, 305, 340):
        a = math.radians(deg)
        px = 18.095 + math.cos(a) * 32.0
        pz = -42.40 + math.sin(a) * 32.0
        yaw = math.atan2(-math.cos(a), -math.sin(a))
        place_chevron(px, pz, yaw, (1.0, 0.72, 0.08))

    # Turn 5 (East straight -> Overpass west approach, center 75.65, 101.58, r ~ 28)
    for deg in (18, 45, 72):
        a = math.radians(deg)
        px = 75.65 + math.cos(a) * 27.6
        pz = 101.58 + math.sin(a) * 27.6
        yaw = math.atan2(-math.cos(a), -math.sin(a))
        place_chevron(px, pz, yaw, (0.08, 0.94, 1.0))

    # West Carousel Hairpin (center -87.45, 98.525, outer r ~ 31.0)
    for deg in (110, 145, 180, 215, 250):
        a = math.radians(deg)
        px = -87.45 + math.cos(a) * 30.8
        pz = 98.525 + math.sin(a) * 30.8
        yaw = math.atan2(-math.cos(a), -math.sin(a))
        place_chevron(px, pz, yaw, (0.98, 0.28, 0.82))

    # Final Bowl Hairpin (center -16.96, 168.50, outer r ~ 30.8)
    for deg in (155, 120, 88, 55, 22):
        a = math.radians(deg)
        px = -16.96 + math.cos(a) * 30.8
        pz = 168.50 + math.sin(a) * 30.8
        yaw = math.atan2(-math.cos(a), -math.sin(a))
        place_chevron(px, pz, yaw, (1.0, 0.72, 0.08))


def add_landmarks(b):
    """Build sculpted landmarks aligned exactly to core.js PRO_CIRCUIT_BUILDINGS."""
    # 1. Main Forza Horizon Grandstand (tribune: 36.9, 82.6, 42.6 x 42.6 x 36.0)
    gx, gz = 36.9, 82.6
    b.box(gx, 4.5, gz, 41.0, 9.0, 40.0, (0.14, 0.18, 0.24), MC_CONCRETE)
    # Tiered spectator seating steps facing west (-X toward start straight)
    for t in range(6):
        ty = 9.0 + t * 2.6
        tx = gx - 16.0 + t * 5.2
        seat_c = (0.20, 0.25, 0.34) if t % 2 == 0 else (0.15, 0.38, 0.56)
        b.box(tx, ty + 1.1, gz, 5.2, 2.2, 39.0, seat_c, MC_CONCRETE)
        # Subtle glowing crowd/aisle LED line
        if t % 2 == 1:
            b.box(tx - 2.65, ty + 0.35, gz, 0.16, 0.24, 37.5, (0.08, 0.90, 1.0), MC_EMISSIVE)
    # VIP Glass Skybox deck + rear support core
    b.box(gx + 13.5, 22.0, gz, 13.0, 26.0, 39.0, (0.85, 0.92, 1.0), MC_GLASS_FACADE, uv_rect=(0.01, 0.51, 0.49, 0.99))
    # Cantilevered stadium roof canopy + floodlight bar
    b.box(gx - 1.5, 34.8, gz, 43.0, 2.2, 42.0, (0.12, 0.16, 0.22), MC_METAL)
    b.box(gx - 22.2, 33.4, gz, 0.9, 0.65, 39.0, (0.96, 0.98, 1.0), MC_EMISSIVE)
    b.box(gx - 22.4, 35.8, gz, 0.45, 0.45, 41.5, (1.0, 0.72, 0.12), MC_EMISSIVE)

    # 2. Pit Lane Garages (garages: -137.9, -29.5, 14.2 x 67.3 x 21.6)
    b.box(-137.9, 6.0, -29.5, 14.0, 12.0, 66.0, (0.88, 0.92, 0.96), MC_IND_FACADE, uv_rect=(0.01, 0.01, 0.49, 0.49))
    b.box(-137.9, 16.5, -29.5, 12.5, 9.0, 62.0, (0.85, 0.92, 1.0), MC_GLASS_FACADE, uv_rect=(0.01, 0.51, 0.49, 0.99))
    b.box(-130.6, 12.3, -29.5, 0.5, 0.5, 65.5, (0.08, 0.94, 1.0), MC_EMISSIVE)
    for bz in (-54, -42, -30, -18, -6):
        b.box(-130.6, 3.2, bz, 0.35, 4.8, 7.6, (0.98, 0.82, 0.48), MC_EMISSIVE)

    # 3. Media Pavilion (house: -35.5, -57.5, 15.5 x 18.8 x 6.8)
    b.box(-35.5, 3.4, -57.5, 15.2, 6.8, 18.4, (0.86, 0.90, 0.96), MC_RESI_FACADE, uv_rect=(0.51, 0.51, 0.99, 0.99))
    b.box(-35.5, 7.0, -57.5, 16.0, 0.45, 19.2, (0.98, 0.25, 0.78), MC_EMISSIVE)

    # 4. Sculpted Motorsport Tire Tower (stack of wheels: 103.8, 56.6, 5.2 x 5.2 x 6.0)
    for k in range(5):
        cy = 0.6 + k * 1.15
        col = (0.11, 0.12, 0.14) if k % 2 == 0 else (0.86, 0.10, 0.14)
        b.cylinder((103.8, cy - 0.5, 56.6), (103.8, cy + 0.5, 56.6), 2.4, 2.4, 12, col, MC_RUBBER, cap1=(k == 4))
    b.cylinder((103.8, 5.8, 56.6), (103.8, 6.15, 56.6), 2.45, 2.45, 12, (1.0, 0.74, 0.10), MC_EMISSIVE, cap1=True)

    # 5. Horizon Hotel & Race Control Tower (tower: 103.9, 200.0, 32.1 x 20.9 x 45.0)
    b.box(103.9, 22.0, 200.0, 31.5, 44.0, 20.4, (0.86, 0.93, 1.0), MC_GLASS_FACADE, uv_rect=(0.01, 0.51, 0.49, 0.99))
    b.box(103.9, 44.6, 200.0, 32.2, 0.9, 21.0, (0.08, 0.94, 1.0), MC_EMISSIVE)
    b.cylinder((103.9, 45.0, 200.0), (103.9, 56.0, 200.0), 0.35, 0.12, 6, (0.7, 0.78, 0.86), MC_CHROME)
    b.box(103.9, 56.4, 200.0, 0.9, 0.9, 0.9, (1.0, 0.12, 0.12), MC_EMISSIVE)

    # 6. Skyline Apex Spire (tower.001: 132.0, -57.2, 29.5 x 29.5 x 65.6)
    b.box(132.0, 22.0, -57.2, 29.0, 44.0, 29.0, (0.84, 0.92, 1.0), MC_GLASS_FACADE, uv_rect=(0.01, 0.51, 0.49, 0.99))
    b.box(132.0, 54.0, -57.2, 22.0, 20.0, 22.0, (0.90, 0.95, 1.0), MC_GLASS_FACADE, uv_rect=(0.01, 0.51, 0.49, 0.99))
    b.box(132.0, 44.5, -57.2, 29.6, 0.85, 29.6, (0.98, 0.25, 0.78), MC_EMISSIVE)
    b.box(132.0, 64.5, -57.2, 22.8, 0.95, 22.8, (0.08, 0.94, 1.0), MC_EMISSIVE)
    b.cylinder((132.0, 65.0, -57.2), (132.0, 82.0, -57.2), 0.42, 0.12, 6, (0.8, 0.86, 0.92), MC_CHROME)
    b.box(132.0, 82.4, -57.2, 1.1, 1.1, 1.1, (1.0, 0.12, 0.12), MC_EMISSIVE)

    # 7. Illuminated Forza Horizon Festival Ferris Wheel (big wheel: -114.3, 185.5, 36 x 28.3 x 34.8)
    fx, fz, fy_hub, fr = -114.3, 185.5, 20.0, 14.8
    # A-frame steel legs
    for dz in (-4.2, 4.2):
        b.cylinder((fx - 10.5, 0.0, fz + dz), (fx, fy_hub, fz + dz * 0.4), 0.65, 0.45, 6, (0.28, 0.34, 0.42), MC_METAL)
        b.cylinder((fx + 10.5, 0.0, fz + dz), (fx, fy_hub, fz + dz * 0.4), 0.65, 0.45, 6, (0.28, 0.34, 0.42), MC_METAL)
    b.cylinder((fx, fy_hub, fz - 2.6), (fx, fy_hub, fz + 2.6), 1.4, 1.4, 10, (0.10, 0.94, 1.0), MC_EMISSIVE, cap0=True, cap1=True)
    spokes = 16
    for k in range(spokes):
        a0 = 2.0 * math.pi * k / spokes
        a1 = 2.0 * math.pi * (k + 1) / spokes
        p0 = (fx + math.cos(a0) * fr, fy_hub + math.sin(a0) * fr, fz)
        p1 = (fx + math.cos(a1) * fr, fy_hub + math.sin(a1) * fr, fz)
        rim_c = (0.08, 0.95, 1.0) if k % 2 == 0 else (1.0, 0.24, 0.78)
        b.cylinder((fx, fy_hub, fz), p0, 0.16, 0.14, 4, (0.78, 0.84, 0.92), MC_CHROME)
        b.cylinder((p0[0], p0[1], fz - 1.5), (p1[0], p1[1], fz - 1.5), 0.28, 0.28, 5, rim_c, MC_EMISSIVE)
        b.cylinder((p0[0], p0[1], fz + 1.5), (p1[0], p1[1], fz + 1.5), 0.28, 0.28, 5, rim_c, MC_EMISSIVE)
        # Glowing passenger gondola pod
        g_col = (1.0, 0.78, 0.16) if k % 3 == 0 else rim_c
        b.box(p0[0], p0[1] - 0.85, fz, 1.6, 1.8, 2.4, g_col, MC_EMISSIVE)

    # 8. Perimeter glowing festival billboards (proud 0.30 m clearance, zero Z-fighting!)
    bb_spots = [
        (-28.0, 54.0, 0.45),
        (56.0, 38.0, -0.35),
        (-78.0, 142.0, 0.25),
        (54.0, 148.0, -0.45),
    ]
    u0, v0, u1, v1 = 0.505, 0.01, 0.995, 0.24
    for bx, bz, byaw in bb_spots:
        b.cylinder((bx, 0.0, bz), (bx, 6.8, bz), 0.45, 0.34, 6, (0.24, 0.29, 0.36), MC_METAL)
        b.box(bx, 9.2, bz, 14.4, 5.2, 0.50, (0.12, 0.16, 0.22), MC_CARBON, yaw=byaw)
        cs, sn = math.cos(byaw), math.sin(byaw)

        def bpt(lx, ly, lz, _bx=bx, _bz=bz, _cs=cs, _sn=sn):
            return (_bx + lx * _cs + lz * _sn, ly, _bz - lx * _sn + lz * _cs)

        b.quad([bpt(-6.8, 6.9, 0.56), bpt(6.8, 6.9, 0.56), bpt(6.8, 11.5, 0.56), bpt(-6.8, 11.5, 0.56)],
               (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        b.quad([bpt(6.8, 6.9, -0.56), bpt(-6.8, 6.9, -0.56), bpt(-6.8, 11.5, -0.56), bpt(6.8, 11.5, -0.56)],
               (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    # 9. Distant scenic skyline towers ringing the coastal island (well outside track!)
    skyline = [
        (-168, 70, 26, 52, 24, MC_GLASS_FACADE, (0.01, 0.51, 0.49, 0.99), (0.08, 0.94, 1.0)),
        (-175, 130, 24, 42, 22, MC_RESI_FACADE, (0.51, 0.51, 0.99, 0.99), (1.0, 0.72, 0.12)),
        (-155, -110, 28, 64, 26, MC_GLASS_FACADE, (0.01, 0.51, 0.49, 0.99), (0.98, 0.24, 0.78)),
        (-65, -138, 30, 56, 24, MC_GLASS_FACADE, (0.01, 0.51, 0.49, 0.99), (0.08, 0.94, 1.0)),
        (18, -146, 32, 74, 28, MC_GLASS_FACADE, (0.01, 0.51, 0.49, 0.99), (1.0, 0.72, 0.12)),
        (92, -135, 26, 48, 24, MC_RESI_FACADE, (0.51, 0.51, 0.99, 0.99), (0.08, 0.94, 1.0)),
        (168, 20, 28, 58, 26, MC_GLASS_FACADE, (0.01, 0.51, 0.49, 0.99), (0.98, 0.24, 0.78)),
        (166, 115, 24, 46, 24, MC_RESI_FACADE, (0.51, 0.51, 0.99, 0.99), (1.0, 0.72, 0.12)),
        (32, 248, 32, 62, 24, MC_GLASS_FACADE, (0.01, 0.51, 0.49, 0.99), (0.08, 0.94, 1.0)),
        (-58, 250, 28, 50, 24, MC_RESI_FACADE, (0.51, 0.51, 0.99, 0.99), (0.98, 0.24, 0.78)),
    ]
    for sx, sz, sw, sh, sd, smat, suv, scrown in skyline:
        b.box(sx, sh * 0.5, sz, sw, sh, sd, (0.82, 0.89, 0.98), smat, uv_rect=suv)
        b.box(sx, sh + 0.45, sz, sw + 0.6, 0.85, sd + 0.6, scrown, MC_EMISSIVE)

    # 10. Sculpted night pine/park trees in safe infield pockets (zero road intrusion!)
    trees = [
        (-28, 12), (-32, 28), (-26, -18), (-22, -36),
        (56, 22), (62, 52), (58, 72), (60, 90),
        (-68, 54), (-84, 52), (-104, 58), (-118, 138),
        (-74, 152), (38, 154), (48, 174), (66, 166),
        (114, 12), (118, 86), (116, 132), (-18, 138),
    ]
    for idx, (tx, tz) in enumerate(trees):
        b.tree(tx, -0.32, tz, height=8.5 + (idx % 3) * 2.4, radius=2.6 + (idx % 2) * 0.8, tone=idx)


def add_island_and_water(b):
    """Coastal night race peninsula turf + dark runoff concrete + encircling ocean water."""
    # Encircling animated reflective bay water (MC_WATER = 0.735)
    b.plane_y(0.0, -1.65, 60.0, 1400.0, 1400.0, (0.02, 0.06, 0.11), MC_WATER)
    # Main manicured night park island plateau
    b.box(-5.0, -1.0, 62.0, 390.0, 1.36, 405.0, (0.055, 0.115, 0.088), MC_CONCRETE, skip_bottom=True)
    # Seawall neon edge promenade strip
    b.box(-5.0, -0.36, -140.5, 392.0, 0.28, 0.8, (0.08, 0.88, 1.0), MC_EMISSIVE)
    b.box(-5.0, -0.36, 264.5, 392.0, 0.28, 0.8, (0.08, 0.88, 1.0), MC_EMISSIVE)
    b.box(-200.0, -0.36, 62.0, 0.8, 0.28, 405.0, (0.98, 0.24, 0.78), MC_EMISSIVE)
    b.box(190.0, -0.36, 62.0, 0.8, 0.28, 405.0, (0.98, 0.24, 0.78), MC_EMISSIVE)
    # Dark asphalt paddock / infield apron beneath key hairpin clusters
    b.plane_y(-16.0, -0.18, 148.0, 68.0, 88.0, (0.085, 0.10, 0.125), MC_CONCRETE)
    b.plane_y(18.0, -0.18, -36.0, 66.0, 66.0, (0.085, 0.10, 0.125), MC_CONCRETE)
    b.plane_y(-84.0, -0.18, 98.0, 62.0, 62.0, (0.085, 0.10, 0.125), MC_CONCRETE)


def generate_forza_parkour_gp():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = bpy.data.materials.new('ForzaParkourMat')

    b = WorldBuilder('ForzaParkourGP', mat)
    add_island_and_water(b)
    pts = build_smooth_centerline()
    add_track_ribbon(b, pts)
    add_suspension_bridge_arches(b)
    add_overpass_piers_and_ribs(b)
    add_start_finish_complex(b)
    add_boost_pads(b)
    add_stunt_ramps(b)
    add_chevron_boards(b)
    add_landmarks(b)

    obj = b.build_object()
    tris = len(obj.data.polygons)
    verts = len(obj.data.vertices)

    out_dir = REPO / 'dist' / 'assets' / 'city'
    out_dir.mkdir(parents=True, exist_ok=True)
    glb_path = out_dir / 'forza_parkour_gp.glb'

    obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_all_vertex_colors=True,
        export_texcoords=True,
        export_materials='NONE',
    )

    size_kb = os.path.getsize(glb_path) / 1024.0
    manifest = {
        'version': '2.1.0-forza-parkour',
        'generator': 'KIYI Blender 5.2 Forza Night GP & Stunt Parkour Pipeline',
        'triangles': tris,
        'vertices': verts,
        'centerline_samples': len(pts),
        'size_kb': round(size_kb, 1),
        'boost_pads': len(BOOST_PADS),
        'stunt_ramps': len(STUNT_RAMPS),
        'grid_slots': 6,
    }
    (out_dir / 'forza_parkour_manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    print(f'SUCCESS: Exported {glb_path} ({size_kb:.1f} KB) | {tris} tris, {verts} verts, {len(pts)} samples')


if __name__ == '__main__':
    generate_forza_parkour_gp()
