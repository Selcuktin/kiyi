"""KIYI 2.1 — Blender 5.2 Forza Night City Master Architectural Kit Generator.

Sculpts 18 bespoke architectural buildings and urban street props in Blender 5.2
with real structural setbacks, vertical glass curtain-wall mullions, chamfered
corners, recessed ground-floor lit podiums, rooftop crowns/spires/helipads/HVAC,
curved cobra streetlamps, cantilevered traffic signals, steel-truss highway
directional gantries, glowing Forza sponsor billboards, multi-tier organic
trees, beveled Jersey barriers, W-beam touge guardrails, modern glass bus
shelters, corrugated shipping containers, and a monumental STS harbor crane.

Every mesh has:
  - Clean architectural UV coordinates mapped to the 1024x1024 Forza Facade &
    Signage Atlas (generated offline in renderer.js)
  - Crisp split normals (flat architectural faces + smooth curved poles/canopies)
  - True 3D BVHTree raytraced Ambient Occlusion baked into Vertex Color RGB
  - Explicit PBR Material Class encoded in Vertex Color Alpha (0..1):
      0.05 = Matte architectural concrete / masonry / asphalt
      0.20 = Textured Glass Curtain Wall Skyscraper (atlas Q1, reflective!)
      0.32 = Textured Art-Deco / Residential Facade (atlas Q2)
      0.44 = Textured Harbor Industrial Cladding (atlas Q3)
      0.56 = Brushed Steel / Dark Architectural Metal / Chrome
      0.68 = Reflective Tinted Glass (storefronts, shelters, balconies)
      0.78 = Organic Foliage / Bark
      0.88 = Textured Illuminated Highway Sign / Neon Billboard (atlas Q4, HDR!)
      0.98 = Pure HDR Emissive Light / Neon Trim / Strobe Beacon / Signal LED

Outputs:
  dist/assets/city/forza_city_kit.glb
  dist/assets/city/forza_city_manifest.json
"""

import json
import math
import os
from pathlib import Path

import bmesh
import bpy
import mathutils
from mathutils.bvhtree import BVHTree

REPO = Path(__file__).resolve().parent.parent

# Material alpha codes (decoded in renderer.js fragment shader)
MC_CONCRETE = 0.05
MC_GLASS_FACADE = 0.20
MC_RESI_FACADE = 0.32
MC_IND_FACADE = 0.44
MC_METAL = 0.56
MC_GLASS = 0.68
MC_FOLIAGE = 0.78
MC_SIGN_EMISSIVE = 0.88
MC_EMISSIVE = 0.98


def hemi_samples(n=10):
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = 0.20 + 0.80 * ((i + 0.5) / n)
        r = math.sqrt(max(0.0, 1.0 - z * z))
        th = golden * i
        dirs.append(mathutils.Vector((math.cos(th) * r, math.sin(th) * r, z)).normalized())
    return dirs


AO_DIRS = hemi_samples(10)


def ortho_basis(n):
    up = mathutils.Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else mathutils.Vector((1.0, 0.0, 0.0))
    t = up.cross(n).normalized()
    return t, n.cross(t).normalized()


class AssetBuilder:
    """Ergonomic Blender 5.2 bmesh builder with UV atlas mapping, normals & AO baking."""

    def __init__(self, name, material):
        self.name = name
        self.material = material
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new('Col')
        self.uv_layer = self.bm.loops.layers.uv.new('UVMap')

    def quad(self, pts, rgb, mat_code, uvs=None, smooth=False):
        vs = [self.bm.verts.new(p) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.smooth = smooth
        if uvs is None:
            uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        rgba = (rgb[0], rgb[1], rgb[2], mat_code)
        for loop, uv in zip(f.loops, uvs):
            loop[self.col_layer] = rgba
            loop[self.uv_layer].uv = uv
        return f

    def tri(self, pts, rgb, mat_code, uvs=None, smooth=False):
        vs = [self.bm.verts.new(p) for p in pts]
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

    def box(self, cx, cy, cz, w, d, h, rgb, mat_code, uv_rect=None, uv_tile=(1.0, 1.0),
            skip_bottom=False, roof_rgb=None, roof_mat=None):
        """Blender Z-up box centered at (cx, cy, cz) with size (w along X, d along Y, h along Z)."""
        x0, x1 = cx - w * 0.5, cx + w * 0.5
        y0, y1 = cy - d * 0.5, cy + d * 0.5
        z0, z1 = cz - h * 0.5, cz + h * 0.5

        def rect_uvs(u_scale, v_scale):
            if uv_rect is None:
                return [(0.0, 0.0), (u_scale, 0.0), (u_scale, v_scale), (0.0, v_scale)]
            u0, v0, u1, v1 = uv_rect
            return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]

        u_w = uv_tile[0]
        v_h = uv_tile[1]
        # Front (-Y), Back (+Y), Right (+X), Left (-X)
        self.quad([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], rgb, mat_code, rect_uvs(u_w, v_h))
        self.quad([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], rgb, mat_code, rect_uvs(u_w, v_h))
        self.quad([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], rgb, mat_code, rect_uvs(u_w, v_h))
        self.quad([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], rgb, mat_code, rect_uvs(u_w, v_h))
        # Top (+Z)
        r_rgb = roof_rgb if roof_rgb is not None else rgb
        r_mat = roof_mat if roof_mat is not None else mat_code
        self.quad([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], r_rgb, r_mat,
                  [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)])
        if not skip_bottom:
            self.quad([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], rgb, mat_code)

    def chamfer_prism(self, cx, cy, z0, z1, w, d, chamfer, rgb, mat_code, uv_rect=None,
                      roof_rgb=None, roof_mat=None):
        """Octagonal chamfered-corner architectural tower section (Z-up)."""
        hx, hy = w * 0.5, d * 0.5
        c = min(chamfer, hx * 0.45, hy * 0.45)
        ring = [
            (cx - hx + c, cy - hy),
            (cx + hx - c, cy - hy),
            (cx + hx, cy - hy + c),
            (cx + hx, cy + hy - c),
            (cx + hx - c, cy + hy),
            (cx - hx + c, cy + hy),
            (cx - hx, cy + hy - c),
            (cx - hx, cy - hy + c),
        ]
        u0, v0, u1, v1 = uv_rect if uv_rect else (0.0, 0.0, 1.0, 1.0)
        n = len(ring)
        for i in range(n):
            p0 = ring[i]
            p1 = ring[(i + 1) % n]
            is_chamfer = (i % 2 == 1)
            # Narrower UV slice on chamfer bevels so windows don't stretch
            uu1 = u0 + (u1 - u0) * (0.28 if is_chamfer else 1.0)
            self.quad(
                [(p0[0], p0[1], z0), (p1[0], p1[1], z0), (p1[0], p1[1], z1), (p0[0], p0[1], z1)],
                rgb, mat_code, [(u0, v0), (uu1, v0), (uu1, v1), (u0, v1)],
            )
        # Roof cap fan
        r_rgb = roof_rgb if roof_rgb is not None else (0.14, 0.17, 0.21)
        r_mat = roof_mat if roof_mat is not None else MC_CONCRETE
        for i in range(n):
            p0 = ring[i]
            p1 = ring[(i + 1) % n]
            self.tri([(cx, cy, z1), (p0[0], p0[1], z1), (p1[0], p1[1], z1)], r_rgb, r_mat)

    def cylinder(self, p0, p1, r0, r1, segs, rgb, mat_code, cap0=False, cap1=False, smooth=True):
        """Tapered cylinder between 3D points p0 -> p1."""
        v0 = mathutils.Vector(p0)
        v1 = mathutils.Vector(p1)
        axis = v1 - v0
        if axis.length < 1e-6:
            return
        d = axis.normalized()
        tx, ty = ortho_basis(d)
        ring0, ring1 = [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            off = tx * ca + ty * sa
            ring0.append(tuple(v0 + off * r0))
            ring1.append(tuple(v1 + off * r1))
        for i in range(segs):
            ni = (i + 1) % segs
            self.quad([ring0[i], ring0[ni], ring1[ni], ring1[i]], rgb, mat_code, smooth=smooth)
            if cap0:
                self.tri([tuple(v0), ring0[ni], ring0[i]], rgb, mat_code)
            if cap1:
                self.tri([tuple(v1), ring1[i], ring1[ni]], rgb, mat_code)

    def foliage_cluster(self, cx, cy, cz, rx, ry, rz, rgb, segs=7, rings=3):
        """Sculpted faceted organic foliage crown lobe with natural bottom-to-top shading."""
        pts = []
        for r in range(rings):
            phi = -0.35 * math.pi + (0.85 * math.pi) * (r / max(1, rings - 1))
            ring_pts = []
            for s in range(segs):
                th = 2.0 * math.pi * s / segs + (r * 0.45)
                # Organic deterministic wobble
                wob = 0.86 + 0.24 * math.sin(th * 3.0 + r * 1.7 + cx)
                px = cx + math.cos(phi) * math.cos(th) * rx * wob
                py = cy + math.cos(phi) * math.sin(th) * ry * wob
                pz = cz + math.sin(phi) * rz * (0.9 + 0.15 * math.cos(th * 2.0))
                ring_pts.append((px, py, pz))
            pts.append(ring_pts)
        top = (cx, cy, cz + rz * 1.05)
        bot = (cx, cy, cz - rz * 0.72)
        for s in range(segs):
            ns = (s + 1) % segs
            bot_rgb = (rgb[0] * 0.62, rgb[1] * 0.65, rgb[2] * 0.68)
            top_rgb = (min(1.0, rgb[0] * 1.18), min(1.0, rgb[1] * 1.18), min(1.0, rgb[2] * 1.12))
            self.tri([bot, pts[0][ns], pts[0][s]], bot_rgb, MC_FOLIAGE)
            for r in range(rings - 1):
                t_col = (rgb[0] * (0.8 + 0.2 * r), rgb[1] * (0.8 + 0.2 * r), rgb[2] * (0.82 + 0.18 * r))
                self.quad([pts[r][s], pts[r][ns], pts[r + 1][ns], pts[r + 1][s]], t_col, MC_FOLIAGE)
            self.tri([top, pts[-1][s], pts[-1][ns]], top_rgb, MC_FOLIAGE)

    def build_object(self, location=(0.0, 0.0, 0.0), bake_ao=True, ao_dist=5.0):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()

        if bake_ao and len(self.bm.faces) > 0:
            verts_co = [v.co.copy() for v in self.bm.verts]
            polys = [tuple(v.index for v in f.verts) for f in self.bm.faces]
            bvh = BVHTree.FromPolygons(verts_co, polys, all_triangles=True)
            zs = [v.z for v in verts_co]
            min_z, max_z = min(zs), max(zs)
            span_z = max(1.0, max_z - min_z)
            cache = {}
            for f in self.bm.faces:
                fn = f.normal
                for loop in f.loops:
                    rgba = loop[self.col_layer]
                    # Do not darken HDR emissives / signs
                    if rgba[3] >= 0.84:
                        continue
                    vco = loop.vert.co
                    key = (
                        int(vco.x * 10), int(vco.y * 10), int(vco.z * 10),
                        int(fn.x * 4), int(fn.y * 4), int(fn.z * 4),
                    )
                    ao = cache.get(key)
                    if ao is None:
                        orig = vco + fn * 0.06
                        tx, ty = ortho_basis(fn)
                        occ = 0.0
                        for sd in AO_DIRS:
                            ray_d = (tx * sd.x + ty * sd.y + fn * sd.z).normalized()
                            hit, _, _, dist = bvh.ray_cast(orig, ray_d, ao_dist)
                            if hit is not None:
                                occ += (1.0 - dist / ao_dist) * 0.72
                            elif ray_d.z < -0.08:
                                tz = (min_z - orig.z) / ray_d.z
                                if 0.0 < tz < ao_dist:
                                    occ += (1.0 - tz / ao_dist) * 0.42
                        vis = 1.0 - occ / len(AO_DIRS)
                        # Ground-contact darkening + subtle top sky bounce
                        h_grad = 0.72 + 0.28 * min(1.0, (vco.z - min_z) / min(span_z, 18.0))
                        ao = max(0.36, min(1.0, vis * h_grad * 1.12))
                        cache[key] = ao
                    loop[self.col_layer] = (rgba[0] * ao, rgba[1] * ao, rgba[2] * ao, rgba[3])

        mesh = bpy.data.meshes.new(self.name)
        mesh.materials.append(self.material)
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.update()

        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = location
        bpy.context.collection.objects.link(obj)
        return obj


# =============================================================================
# 1. BESPOKE FORZA ARCHITECTURAL BUILDINGS (6 DISTINCT ARCHETYPES)
# =============================================================================

def build_tower_glass_apex(mat):
    """Sleek chamfered Tokyo/Miami glass-curtain skyscraper with setbacks, vertical fins,
    lit ground showroom lobby, sky-crown neon ring, penthouse HVAC & twin aviation spires."""
    b = AssetBuilder('FZ_Tower_GlassApex', mat)
    w, d, _h = 20.0, 20.0, 56.0
    # Ground podium stone/dark-steel base + recessed glowing glass lobby showroom (0.28m depth clearance, 0 Z-fighting!)
    b.box(0, 0, 2.75, w + 0.4, d + 0.4, 5.5, (0.14, 0.17, 0.22), MC_CONCRETE, skip_bottom=True)
    b.box(0, 0, 2.6, w + 0.96, d + 0.96, 3.8, (0.55, 0.72, 0.88), MC_GLASS, skip_bottom=True)
    # Ground-floor colonnade pillars around perimeter
    for s in (-1, 1):
        for off in (-7.2, -2.4, 2.4, 7.2):
            b.box(off, s * (d * 0.5 + 0.55), 2.75, 0.75, 0.75, 5.5, (0.22, 0.27, 0.34), MC_METAL, skip_bottom=True)
            b.box(s * (w * 0.5 + 0.55), off, 2.75, 0.75, 0.75, 5.5, (0.22, 0.27, 0.34), MC_METAL, skip_bottom=True)
    # Glowing lobby ceiling cornice strip & cantilevered glass awning
    b.box(0, 0, 5.6, w + 1.8, d + 1.8, 0.45, (0.25, 0.31, 0.38), MC_METAL)
    b.box(0, 0, 5.32, w + 1.5, d + 1.5, 0.16, (1.0, 0.86, 0.58), MC_EMISSIVE)

    # Lower main chamfered glass curtain-wall shaft (z: 5.8 .. 36.0)
    b.chamfer_prism(0, 0, 5.8, 36.0, w - 0.6, d - 0.6, 2.2, (0.85, 0.92, 1.0), MC_GLASS_FACADE,
                    uv_rect=(0.0, 0.5, 0.5, 1.0), roof_rgb=(0.16, 0.20, 0.26), roof_mat=MC_CONCRETE)
    # Vertical structural aluminum fins along lower shaft (gives crisp Forza silhouette!)
    for s in (-1, 1):
        for off in (-6.0, -2.0, 2.0, 6.0):
            b.box(off, s * (d * 0.5 - 0.2), 20.9, 0.32, 0.45, 30.0, (0.28, 0.34, 0.42), MC_METAL)
            b.box(s * (w * 0.5 - 0.2), off, 20.9, 0.45, 0.32, 30.0, (0.28, 0.34, 0.42), MC_METAL)
    # Mid setback architectural light-band cornice
    b.box(0, 0, 36.2, w - 0.1, d - 0.1, 0.75, (0.20, 0.25, 0.32), MC_METAL)
    b.box(0, 0, 36.2, w + 0.08, d + 0.08, 0.22, (0.22, 0.86, 1.0), MC_EMISSIVE)

    # Upper stepped glass tower (z: 36.5 .. 52.5)
    b.chamfer_prism(0, 0, 36.5, 52.5, w * 0.74, d * 0.74, 1.8, (0.88, 0.95, 1.0), MC_GLASS_FACADE,
                    uv_rect=(0.0, 0.5, 0.5, 1.0), roof_rgb=(0.14, 0.18, 0.24), roof_mat=MC_CONCRETE)
    # Slanted glass architectural crown & glowing cyan-white halo band
    b.chamfer_prism(0, 0, 52.5, 56.0, w * 0.62, d * 0.62, 1.6, (0.22, 0.29, 0.38), MC_METAL)
    b.box(0, 0, 52.8, w * 0.76, d * 0.76, 0.35, (0.26, 0.90, 1.0), MC_EMISSIVE)
    b.box(0, 0, 55.8, w * 0.64, d * 0.64, 0.28, (0.95, 0.98, 1.0), MC_EMISSIVE)

    # Rooftop mechanical penthouse + twin steel spires + glowing red aviation beacons
    b.box(-2.2, 1.2, 57.6, 5.2, 4.4, 3.2, (0.18, 0.22, 0.28), MC_METAL)
    for sx, sy, sh in ((2.6, -1.8, 10.5), (-1.8, 2.2, 7.2)):
        b.cylinder((sx, sy, 56.0), (sx, sy, 56.0 + sh), 0.28, 0.07, 6, (0.45, 0.52, 0.60), MC_METAL, cap1=True)
        b.box(sx, sy, 56.0 + sh + 0.32, 0.55, 0.55, 0.55, (1.0, 0.12, 0.14), MC_EMISSIVE)
    return b.build_object(ao_dist=6.0)


def build_tower_metro_plaza(mat):
    """Modernist downtown skyscraper with bold exoskeleton ribs, glowing mid sky-terrace,
    warm amber-magenta crown accent, rooftop helipad and signage band."""
    b = AssetBuilder('FZ_Tower_MetroPlaza', mat)
    w, d, _h = 20.0, 20.0, 50.0
    # Dark granite podium + glowing showroom corner bays (0.28m clearance, 0 Z-fighting!)
    b.box(0, 0, 3.0, w + 0.2, d + 0.2, 6.0, (0.12, 0.15, 0.19), MC_CONCRETE, skip_bottom=True)
    b.box(0, 0, 2.8, w + 0.84, d - 3.6, 4.2, (0.82, 0.70, 0.54), MC_GLASS, skip_bottom=True)
    b.box(0, 0, 2.8, w - 3.6, d + 0.84, 4.2, (0.82, 0.70, 0.54), MC_GLASS, skip_bottom=True)
    b.box(0, 0, 6.1, w + 1.4, d + 1.4, 0.45, (0.24, 0.28, 0.34), MC_METAL)

    # Lower structural body (z: 6.3 .. 32.0)
    b.box(0, 0, 19.15, w - 0.8, d - 0.8, 25.7, (0.90, 0.90, 0.94), MC_GLASS_FACADE,
          uv_rect=(0.0, 0.5, 0.5, 1.0), skip_bottom=True)
    # 4 heavy architectural corner piers extending up to sky-terrace
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(sx * (w * 0.5 - 0.6), sy * (d * 0.5 - 0.6), 27.5, 2.6, 2.6, 43.0, (0.20, 0.24, 0.30), MC_CONCRETE)
    # Horizontal architectural floor spandrel bands
    for fz in (13.0, 20.0, 27.0):
        b.box(0, 0, fz, w - 0.3, d - 0.3, 0.55, (0.24, 0.29, 0.35), MC_METAL)

    # Recessed illuminated sky-terrace deck (z: 32.0 .. 35.5)
    b.box(0, 0, 33.75, w * 0.74, d * 0.74, 3.5, (0.60, 0.72, 0.85), MC_GLASS)
    b.box(0, 0, 32.3, w - 0.2, d - 0.2, 0.45, (1.0, 0.66, 0.24), MC_EMISSIVE)
    # Upper crown block (z: 35.5 .. 49.0)
    b.box(0, 0, 42.25, w * 0.84, d * 0.84, 13.5, (0.92, 0.94, 0.98), MC_GLASS_FACADE,
          uv_rect=(0.0, 0.5, 0.5, 1.0))
    # Roof parapet + glowing magenta/gold corporate crown band
    b.box(0, 0, 49.4, w * 0.88, d * 0.88, 1.1, (0.16, 0.20, 0.26), MC_METAL)
    b.box(0, 0, 48.2, w * 0.86, d * 0.86, 0.32, (1.0, 0.32, 0.62), MC_EMISSIVE)
    # Rooftop helipad ring + twin HVAC units + mast
    b.cylinder((0, 0, 49.95), (0, 0, 50.35), 5.2, 5.2, 16, (0.22, 0.26, 0.32), MC_CONCRETE, cap1=True)
    b.cylinder((0, 0, 50.36), (0, 0, 50.44), 4.1, 4.1, 16, (1.0, 0.78, 0.22), MC_EMISSIVE, cap1=True)
    b.cylinder((0, 0, 50.45), (0, 0, 50.52), 3.6, 3.6, 16, (0.18, 0.22, 0.28), MC_CONCRETE, cap1=True)
    b.cylinder((6.2, 6.2, 49.5), (6.2, 6.2, 56.5), 0.22, 0.06, 6, (0.45, 0.50, 0.56), MC_METAL, cap1=True)
    b.box(6.2, 6.2, 56.8, 0.5, 0.5, 0.5, (1.0, 0.14, 0.16), MC_EMISSIVE)
    return b.build_object(ao_dist=6.0)


def build_bldg_coastal_artdeco(mat):
    """Coastal urban mid-rise with stone retail storefronts, recessed warm shop windows,
    vertical pilasters, projecting cornices, penthouse & rooftop water tower."""
    b = AssetBuilder('FZ_Bldg_CoastalArtDeco', mat)
    w, d, _h = 18.0, 18.0, 26.0
    # Ground-floor commercial retail base + warm lit storefront windows & awnings
    b.box(0, 0, 2.25, w + 0.5, d + 0.5, 4.5, (0.24, 0.23, 0.22), MC_CONCRETE, skip_bottom=True)
    for s in (-1, 1):
        # Warm glowing shopfront window ribbon
        b.box(0, s * (d * 0.5 + 0.28), 2.1, w - 2.4, 0.12, 2.8, (1.0, 0.84, 0.56), MC_EMISSIVE)
        b.box(s * (w * 0.5 + 0.28), 0, 2.1, 0.12, d - 2.4, 2.8, (1.0, 0.84, 0.56), MC_EMISSIVE)
        # Retail awning canopy
        b.box(0, s * (d * 0.5 + 0.85), 3.85, w - 1.6, 1.35, 0.22, (0.18, 0.24, 0.30), MC_METAL)
        b.box(s * (w * 0.5 + 0.85), 0, 3.85, 1.35, d - 1.6, 0.22, (0.18, 0.24, 0.30), MC_METAL)
    # Stone belt course ledge
    b.box(0, 0, 4.75, w + 0.9, d + 0.9, 0.55, (0.34, 0.32, 0.29), MC_CONCRETE)

    # Main textured residential/art-deco facade (z: 5.0 .. 24.0)
    b.box(0, 0, 14.5, w, d, 19.0, (0.94, 0.90, 0.84), MC_RESI_FACADE,
          uv_rect=(0.5, 0.5, 1.0, 1.0), skip_bottom=True)
    # Architectural pilasters framing the corners & center bay
    for s in (-1, 1):
        for off in (-8.4, -3.0, 3.0, 8.4):
            b.box(off, s * (d * 0.5 + 0.18), 14.5, 0.9, 0.45, 19.2, (0.32, 0.30, 0.28), MC_CONCRETE)
            b.box(s * (w * 0.5 + 0.18), off, 14.5, 0.45, 0.9, 19.2, (0.32, 0.30, 0.28), MC_CONCRETE)
    # Projecting classical cornice parapet
    b.box(0, 0, 24.4, w + 1.1, d + 1.1, 0.9, (0.36, 0.34, 0.31), MC_CONCRETE)
    b.box(0, 0, 25.3, w + 0.4, d + 0.4, 0.9, (0.24, 0.23, 0.22), MC_CONCRETE)
    # Recessed rooftop penthouse + classic timber/steel water tower + AC boxes
    b.box(-2.0, -1.5, 27.2, 8.5, 7.5, 3.0, (0.28, 0.28, 0.30), MC_CONCRETE)
    # Water tower on legs
    wt_x, wt_y = 4.6, 4.2
    for lx in (-0.8, 0.8):
        for ly in (-0.8, 0.8):
            b.box(wt_x + lx, wt_y + ly, 26.8, 0.18, 0.18, 2.2, (0.22, 0.25, 0.28), MC_METAL)
    b.cylinder((wt_x, wt_y, 27.8), (wt_x, wt_y, 30.2), 1.45, 1.45, 10, (0.38, 0.30, 0.24), MC_CONCRETE, cap0=True)
    b.cylinder((wt_x, wt_y, 30.2), (wt_x, wt_y, 31.3), 1.55, 0.08, 10, (0.22, 0.26, 0.30), MC_METAL, cap1=True)
    return b.build_object(ao_dist=5.0)


def build_bldg_modern_loft(mat):
    """Contemporary terraced coastal hotel/loft with wrap-around illuminated glass
    balconies, dark steel slabs, and glowing rooftop lounge pergola."""
    b = AssetBuilder('FZ_Bldg_ModernLoft', mat)
    w, d, _h = 18.0, 18.0, 24.0
    # Illuminated glass lobby ground floor
    b.box(0, 0, 2.2, w - 0.8, d - 0.8, 4.4, (0.68, 0.80, 0.90), MC_GLASS, skip_bottom=True)
    b.box(0, 0, 4.55, w + 1.2, d + 1.2, 0.45, (0.26, 0.30, 0.35), MC_CONCRETE)
    # Main textured residential core
    b.box(0, 0, 14.3, w - 1.2, d - 1.2, 19.2, (0.88, 0.90, 0.94), MC_RESI_FACADE,
          uv_rect=(0.5, 0.5, 1.0, 1.0), skip_bottom=True)
    # Stacked overhanging white-concrete balcony floor slabs + tinted glass balustrades
    for fz in (8.0, 11.6, 15.2, 18.8, 22.4):
        b.box(0, 0, fz, w + 0.8, d + 0.8, 0.34, (0.34, 0.38, 0.44), MC_CONCRETE)
        # Balcony glass railing band
        b.box(0, 0, fz + 0.62, w + 0.72, d + 0.72, 0.85, (0.36, 0.52, 0.64), MC_GLASS)
    # Subtle warm architectural soffit glow under top overhang
    b.box(0, 0, 23.9, w + 0.9, d + 0.9, 0.42, (0.22, 0.26, 0.32), MC_METAL)
    b.box(0, 0, 23.62, w + 0.5, d + 0.5, 0.16, (1.0, 0.78, 0.42), MC_EMISSIVE)
    # Rooftop lounge pergola beams
    for px in (-4.5, 4.5):
        for py in (-4.5, 4.5):
            b.box(px, py, 25.4, 0.32, 0.32, 2.8, (0.22, 0.25, 0.29), MC_METAL)
    for k in range(-4, 5, 2):
        b.box(0, k * 1.05, 26.85, 9.6, 0.20, 0.22, (0.28, 0.32, 0.38), MC_METAL)
    return b.build_object(ao_dist=4.5)


def build_bldg_harbor_terminal(mat):
    """Detailed industrial port warehouse/terminal with pitched corrugated roof,
    external steel portal frames, recessed loading docks, safety bollards & floodlights."""
    b = AssetBuilder('FZ_Bldg_HarborTerminal', mat)
    w, d, h = 24.0, 22.0, 9.5
    # Textured corrugated steel industrial body
    b.box(0, 0, h * 0.5, w, d, h, (0.85, 0.88, 0.92), MC_IND_FACADE,
          uv_rect=(0.0, 0.0, 0.5, 0.5), skip_bottom=True)
    # Pitched ribbed steel roof
    ridge_h = h + 3.2
    x0, x1 = -w * 0.5 - 0.5, w * 0.5 + 0.5
    y0, y1 = -d * 0.5 - 0.5, d * 0.5 + 0.5
    b.quad([(x0, y0, h), (0, y0, ridge_h), (0, y1, ridge_h), (x0, y1, h)], (0.26, 0.31, 0.37), MC_METAL)
    b.quad([(0, y0, ridge_h), (x1, y0, h), (x1, y1, h), (0, y1, ridge_h)], (0.22, 0.27, 0.33), MC_METAL)
    b.tri([(x0, y0, h), (x1, y0, h), (0, y0, ridge_h)], (0.20, 0.25, 0.31), MC_METAL)
    b.tri([(x1, y1, h), (x0, y1, h), (0, y1, ridge_h)], (0.20, 0.25, 0.31), MC_METAL)
    b.box(0, 0, ridge_h + 0.15, 0.6, d + 1.1, 0.35, (0.16, 0.20, 0.26), MC_METAL)

    # External steel I-beam ribs along walls
    for ry in (-9.0, -3.0, 3.0, 9.0):
        for sx in (-1, 1):
            b.box(sx * (w * 0.5 + 0.18), ry, h * 0.5, 0.38, 0.42, h, (0.18, 0.22, 0.28), MC_METAL, skip_bottom=True)
    # Loading dock canopies + warm industrial amber floodlight strips + yellow bollards
    for sy in (-1, 1):
        b.box(0, sy * (d * 0.5 + 1.1), 5.2, w - 3.0, 2.2, 0.25, (0.16, 0.21, 0.27), MC_METAL)
        for bx in (-7.0, 0.0, 7.0):
            # Roller shutter bay + glowing amber dock light
            b.box(bx, sy * (d * 0.5 + 0.08), 2.3, 4.4, 0.18, 4.6, (0.24, 0.28, 0.34), MC_METAL)
            b.box(bx, sy * (d * 0.5 + 0.35), 4.95, 1.4, 0.25, 0.18, (1.0, 0.78, 0.32), MC_EMISSIVE)
            # Yellow safety bollards framing each bay
            for dx in (-2.5, 2.5):
                b.cylinder((bx + dx, sy * (d * 0.5 + 0.8), 0.0), (bx + dx, sy * (d * 0.5 + 0.8), 1.05),
                           0.14, 0.14, 6, (0.95, 0.74, 0.10), MC_METAL, cap1=True)
    # Rooftop ventilation cowls
    for vy in (-5.5, 0.0, 5.5):
        b.cylinder((0.0, vy, ridge_h + 0.2), (0.0, vy, ridge_h + 1.3), 0.75, 0.55, 8, (0.34, 0.39, 0.45), MC_METAL, cap1=True)
    return b.build_object(ao_dist=4.5)


def build_bldg_parking_deck(mat):
    """Tokyo Drift / Forza multi-story open parking garage with concrete decks,
    structural columns, safety barriers & glowing fluorescent interior ceilings."""
    b = AssetBuilder('FZ_Bldg_ParkingDeck', mat)
    w, d = 20.0, 20.0
    floors = 4
    fh = 3.6
    # Dark interior core stairwell/elevator tower
    b.box(0, 0, floors * fh * 0.5 + 1.0, w * 0.46, d * 0.46, floors * fh + 2.0, (0.16, 0.20, 0.25), MC_CONCRETE, skip_bottom=True)
    for f in range(floors + 1):
        fz = f * fh + 0.22
        # Concrete floor slab & perimeter parapet wall
        b.box(0, 0, fz, w, d, 0.44, (0.26, 0.30, 0.35), MC_CONCRETE)
        if f > 0:
            # Perimeter safety knee wall
            for s in (-1, 1):
                b.box(0, s * (d * 0.5 - 0.18), fz + 0.65, w, 0.36, 0.95, (0.30, 0.34, 0.39), MC_CONCRETE)
                b.box(s * (w * 0.5 - 0.18), 0, fz + 0.65, 0.36, d, 0.95, (0.30, 0.34, 0.39), MC_CONCRETE)
            # Glowing interior cool-white/cyan fluorescent ceiling light strips visible from street!
            b.box(0, 0, fz - 0.28, w - 2.6, d - 2.6, 0.12, (0.80, 0.94, 1.0), MC_EMISSIVE)
    # Perimeter concrete columns
    top_z = floors * fh + 0.44
    for sx in (-1, 1):
        for off in (-9.2, -3.1, 3.1, 9.2):
            b.box(off, sx * (d * 0.5 - 0.45), top_z * 0.5, 0.85, 0.85, top_z, (0.32, 0.36, 0.42), MC_CONCRETE, skip_bottom=True)
            b.box(sx * (w * 0.5 - 0.45), off, top_z * 0.5, 0.85, 0.85, top_z, (0.32, 0.36, 0.42), MC_CONCRETE, skip_bottom=True)
    # Iconic glowing blue "P" neon parking sign box on front corner
    b.box(w * 0.5 + 0.45, -6.5, 7.2, 0.45, 2.2, 2.6, (0.12, 0.16, 0.22), MC_METAL)
    b.box(w * 0.5 + 0.68, -6.5, 7.2, 0.10, 1.8, 2.2, (0.14, 0.72, 1.0), MC_EMISSIVE)
    return b.build_object(ao_dist=4.5)


# =============================================================================
# 2. SCULPTED STREET FURNITURE, GANTRIES, TREES & HARBOR LANDMARKS
# =============================================================================

def build_prop_cobra_lamp(mat):
    """Sleek curved highway/boulevard cobra-head LED streetlamp (origin at pole base, arm extends -X)."""
    b = AssetBuilder('FZ_Prop_CobraLamp', mat)
    # Cast concrete & dark steel base plinth
    b.cylinder((0, 0, 0.0), (0, 0, 0.45), 0.24, 0.18, 8, (0.20, 0.24, 0.29), MC_METAL, cap1=True)
    # Tapered octagonal mast pole
    b.cylinder((0, 0, 0.45), (0, 0, 5.85), 0.13, 0.075, 8, (0.26, 0.31, 0.37), MC_METAL)
    # Smooth curved arch arm extending toward roadway (-X)
    arm_pts = [
        (0.0, 0.0, 5.80),
        (-0.35, 0.0, 6.45),
        (-1.10, 0.0, 6.82),
        (-2.15, 0.0, 6.95),
        (-2.85, 0.0, 6.92),
    ]
    for i in range(len(arm_pts) - 1):
        b.cylinder(arm_pts[i], arm_pts[i + 1], 0.068 - i * 0.005, 0.062 - i * 0.005, 6, (0.26, 0.31, 0.37), MC_METAL)
    # Sculpted aluminum cobra-head luminaire housing + glowing warm-gold LED lens
    b.box(-3.15, 0.0, 6.92, 0.95, 0.44, 0.18, (0.30, 0.35, 0.42), MC_METAL)
    b.quad(
        [(-3.55, -0.17, 6.81), (-2.75, -0.17, 6.81), (-2.75, 0.17, 6.81), (-3.55, 0.17, 6.81)],
        (1.0, 0.88, 0.62), MC_EMISSIVE,
    )
    return b.build_object(bake_ao=False)


def build_prop_traffic_signal(mat):
    """Cantilevered urban traffic signal gantry at intersections with 3-lens hooded heads."""
    b = AssetBuilder('FZ_Prop_TrafficSignal', mat)
    b.cylinder((0, 0, 0.0), (0, 0, 0.5), 0.26, 0.20, 8, (0.22, 0.26, 0.31), MC_METAL, cap1=True)
    b.cylinder((0, 0, 0.5), (0, 0, 6.2), 0.16, 0.11, 8, (0.24, 0.29, 0.35), MC_METAL, cap1=True)
    # Horizontal cantilevered boom arm extending over roadway (-X)
    b.cylinder((0, 0, 5.85), (-6.8, 0, 5.95), 0.10, 0.065, 6, (0.26, 0.31, 0.37), MC_METAL, cap1=True)
    # Two vertical signal heads (near and far lanes)
    for sx in (-3.2, -6.1):
        b.box(sx, 0.0, 5.25, 0.38, 0.34, 1.18, (0.12, 0.14, 0.17), MC_METAL)
        # Red (top), Amber (mid), Green (bottom - lit!)
        for ly, col in ((5.58, (0.35, 0.05, 0.05)), (5.25, (0.32, 0.22, 0.04)), (4.92, (0.14, 1.0, 0.52))):
            mc = MC_EMISSIVE if ly < 5.0 else MC_CONCRETE
            b.box(sx, -0.19, ly, 0.22, 0.05, 0.22, col, mc)
            b.box(sx, 0.19, ly, 0.22, 0.05, 0.22, col, mc)
    return b.build_object(bake_ao=False)


def build_prop_highway_gantry(mat):
    """Sculpted steel box-truss highway overhead sign gantry spanning 26.8m outside curbs,
    with 3 crisp UV-mapped reflective highway directional sign panels (NEVER blocks road!)."""
    b = AssetBuilder('FZ_Prop_HighwayGantry', mat)
    span_x = 13.4  # Legs sit safely on sidewalks outside the 24m road!
    h = 8.4
    # Twin steel H-frame lattice legs on left & right sidewalks
    for s in (-1, 1):
        lx = s * span_x
        b.box(lx, 0.0, 0.45, 1.2, 1.8, 0.9, (0.28, 0.32, 0.37), MC_CONCRETE, skip_bottom=True)
        for dy in (-0.52, 0.52):
            b.box(lx, dy, h * 0.5, 0.34, 0.34, h, (0.30, 0.36, 0.43), MC_METAL, skip_bottom=True)
        for hz in (2.4, 4.8, 7.2):
            b.box(lx, 0.0, hz, 0.24, 1.1, 0.22, (0.28, 0.34, 0.40), MC_METAL)
    # Overhead twin horizontal steel truss chords + vertical web struts
    for hz in (7.4, 8.7):
        for dy in (-0.42, 0.42):
            b.box(0.0, dy, hz, span_x * 2.0 + 0.6, 0.22, 0.22, (0.32, 0.38, 0.46), MC_METAL)
    for tx in range(-12, 13, 3):
        b.box(float(tx), 0.0, 8.05, 0.18, 0.85, 1.32, (0.26, 0.32, 0.39), MC_METAL)

    # 3 crisp UV-mapped highway directional signboards (mapped to Atlas Q4 highway sign sub-rect!)
    # UV Q4 (u: 0.5..1.0, v: 0.0..0.5): top half (v: 0.25..0.50) = highway directional sign!
    sign_specs = [
        (-7.2, 5.4, 2.25, (0.50, 0.26, 0.74, 0.49)),
        (0.0, 6.4, 2.35, (0.75, 0.26, 0.99, 0.49)),
        (7.2, 5.4, 2.25, (0.50, 0.26, 0.74, 0.49)),
    ]
    for sx, sw, sh, uv_r in sign_specs:
        # Steel backing housing mounted proud outside the truss chords (zero chord clipping or Z-fighting!)
        b.box(sx, 0.0, 8.05, sw + 0.22, 1.06, sh + 0.22, (0.14, 0.18, 0.24), MC_METAL)
        u0, v0, u1, v1 = uv_r
        # Front (-Y) and Back (+Y) reflective illuminated highway signs proud by 0.16m outside housing
        x0, x1 = sx - sw * 0.5, sx + sw * 0.5
        z0, z1 = 8.05 - sh * 0.5, 8.05 + sh * 0.5
        b.quad([(x0, -0.68, z0), (x1, -0.68, z0), (x1, -0.68, z1), (x0, -0.68, z1)],
               (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        b.quad([(x1, 0.68, z0), (x0, 0.68, z0), (x0, 0.68, z1), (x1, 0.68, z1)],
               (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        # Top overhead sign illuminator lamps
        for lx in (sx - sw * 0.28, sx + sw * 0.28):
            b.box(lx, -1.05, z1 + 0.18, 0.48, 0.28, 0.12, (0.95, 0.98, 1.0), MC_EMISSIVE)
    return b.build_object(bake_ao=False)


def build_prop_neon_billboard(mat):
    """Sculpted urban Forza motorsport/neon billboard on steel monopole & catwalk truss."""
    b = AssetBuilder('FZ_Prop_NeonBillboard', mat)
    # Monopole support & steel frame
    b.cylinder((0, 0, 0.0), (0, 0, 6.2), 0.42, 0.34, 8, (0.24, 0.29, 0.36), MC_METAL, cap1=True)
    bw, bh = 11.2, 4.4
    cz = 8.2
    b.box(0, 0, cz, bw + 0.4, 0.42, bh + 0.4, (0.14, 0.18, 0.24), MC_METAL)
    # Catwalk & angled spotlights
    b.box(0, -0.85, cz - bh * 0.5 - 0.18, bw + 0.2, 0.95, 0.14, (0.26, 0.32, 0.38), MC_METAL)
    for lx in (-4.0, 0.0, 4.0):
        b.box(lx, -1.15, cz - bh * 0.5 + 0.08, 0.42, 0.26, 0.18, (1.0, 0.94, 0.80), MC_EMISSIVE)
    # UV Q4 bottom half (u: 0.5..1.0, v: 0.0..0.25) = glowing motorsport/cyber billboard graphic! (0.22m clearance)
    x0, x1 = -bw * 0.5, bw * 0.5
    z0, z1 = cz - bh * 0.5, cz + bh * 0.5
    u0, v0, u1, v1 = 0.505, 0.01, 0.995, 0.24
    b.quad([(x0, -0.44, z0), (x1, -0.44, z0), (x1, -0.44, z1), (x0, -0.44, z1)],
           (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    b.quad([(x1, 0.44, z0), (x0, 0.44, z0), (x0, 0.44, z1), (x1, 0.44, z1)],
           (1.0, 1.0, 1.0), MC_SIGN_EMISSIVE, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    return b.build_object(bake_ao=False)


def build_prop_tree_boulevard(mat):
    """Sculpted coastal boulevard ornamental tree inside a granite sidewalk planter."""
    b = AssetBuilder('FZ_Prop_TreeBoulevard', mat)
    # Granite planter curb & soil bed
    b.box(0, 0, 0.18, 2.2, 2.2, 0.36, (0.34, 0.38, 0.42), MC_CONCRETE, skip_bottom=True)
    b.box(0, 0, 0.37, 1.85, 1.85, 0.06, (0.14, 0.12, 0.10), MC_CONCRETE, skip_bottom=True)
    # Tapered organic bark trunk & 3 upper limbs
    b.cylinder((0, 0, 0.36), (0.08, -0.05, 2.85), 0.24, 0.14, 7, (0.24, 0.17, 0.12), MC_FOLIAGE)
    branches = [
        ((0.06, -0.04, 2.55), (0.85, 0.55, 4.1)),
        ((0.05, -0.02, 2.65), (-0.80, 0.45, 4.2)),
        ((0.04, -0.05, 2.75), (0.10, -0.85, 4.3)),
    ]
    for p0, p1 in branches:
        b.cylinder(p0, p1, 0.11, 0.055, 5, (0.24, 0.17, 0.12), MC_FOLIAGE)
    # Multi-lobe lush layered foliage crown (reads organic & volumetric in night lighting!)
    b.foliage_cluster(0.0, 0.0, 5.15, 2.15, 2.15, 1.45, (0.12, 0.34, 0.22), segs=7, rings=3)
    b.foliage_cluster(1.05, 0.65, 4.35, 1.45, 1.40, 1.05, (0.10, 0.29, 0.19), segs=6, rings=2)
    b.foliage_cluster(-0.98, 0.52, 4.45, 1.42, 1.45, 1.08, (0.13, 0.36, 0.23), segs=6, rings=2)
    b.foliage_cluster(0.12, -1.02, 4.50, 1.38, 1.38, 1.00, (0.11, 0.31, 0.20), segs=6, rings=2)
    return b.build_object(ao_dist=2.5)


def build_prop_tree_pine(mat):
    """Multi-tiered mountain touge pine tree (4 organic drooping branch whorls)."""
    b = AssetBuilder('FZ_Prop_TreePine', mat)
    b.cylinder((0, 0, 0.0), (0, 0, 7.6), 0.34, 0.08, 7, (0.22, 0.15, 0.10), MC_FOLIAGE, cap1=True)
    tiers = [
        (2.3, 3.2, 2.1, (0.08, 0.23, 0.16)),
        (4.1, 2.55, 1.95, (0.10, 0.28, 0.19)),
        (5.7, 1.85, 1.75, (0.12, 0.33, 0.22)),
        (7.1, 1.15, 1.55, (0.15, 0.38, 0.25)),
    ]
    segs = 9
    for idx, (base_z, rad, th, col) in enumerate(tiers):
        apex = (0.0, 0.0, base_z + th)
        rim = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs + idx * 0.35
            # Alternating branch tips for real pine silhouette!
            r = rad * (1.08 if s % 2 == 0 else 0.78)
            dz = -0.22 if s % 2 == 0 else 0.08
            rim.append((math.cos(a) * r, math.sin(a) * r, base_z + dz))
        dark = (col[0] * 0.55, col[1] * 0.58, col[2] * 0.62)
        for s in range(segs):
            ns = (s + 1) % segs
            b.tri([apex, rim[s], rim[ns]], col, MC_FOLIAGE)
            b.tri([(0.0, 0.0, base_z + 0.35), rim[ns], rim[s]], dark, MC_FOLIAGE)
    return b.build_object(ao_dist=2.5)


def build_prop_bus_shelter(mat):
    """Modern illuminated coastal glass transit shelter with bench & glowing poster box."""
    b = AssetBuilder('FZ_Prop_BusShelter', mat)
    # Brushed steel frame & cantilevered tinted glass canopy
    for sx in (-2.1, 0.0, 2.1):
        b.box(sx, 0.72, 1.35, 0.12, 0.12, 2.7, (0.28, 0.34, 0.40), MC_METAL, skip_bottom=True)
    b.box(0.0, 0.0, 2.76, 4.8, 1.9, 0.14, (0.24, 0.30, 0.37), MC_METAL)
    b.box(0.0, 0.0, 2.66, 4.4, 1.4, 0.05, (0.94, 0.97, 1.0), MC_EMISSIVE)
    # Rear glass windscreen
    b.box(0.0, 0.72, 1.38, 4.1, 0.06, 2.35, (0.45, 0.66, 0.78), MC_GLASS)
    # Glowing side ad lightbox (MUPI)
    b.box(2.22, 0.0, 1.38, 0.24, 1.35, 2.4, (0.16, 0.20, 0.26), MC_METAL, skip_bottom=True)
    b.box(2.35, 0.0, 1.38, 0.05, 1.12, 2.05, (0.20, 0.85, 1.0), MC_EMISSIVE)
    b.box(2.09, 0.0, 1.38, 0.05, 1.12, 2.05, (1.0, 0.56, 0.22), MC_EMISSIVE)
    # Wooden/steel passenger bench
    b.box(-0.6, 0.42, 0.52, 2.4, 0.48, 0.09, (0.42, 0.30, 0.20), MC_CONCRETE)
    return b.build_object(bake_ao=False)


def build_prop_jersey_barrier(mat):
    """Beveled New Jersey concrete highway barrier with amber/red LED cat's-eye reflectors."""
    b = AssetBuilder('FZ_Prop_JerseyBarrier', mat)
    hl = 2.0
    # True New Jersey barrier cross-section profile (x, z)
    prof = [(-0.34, 0.0), (0.34, 0.0), (0.34, 0.14), (0.18, 0.32), (0.13, 0.86), (-0.13, 0.86), (-0.18, 0.32), (-0.34, 0.14)]
    n = len(prof)
    for i in range(n):
        x0, z0 = prof[i]
        x1, z1 = prof[(i + 1) % n]
        if i == 0:
            continue  # skip bottom
        b.quad([(x0, -hl, z0), (x1, -hl, z1), (x1, hl, z1), (x0, hl, z0)], (0.46, 0.48, 0.51), MC_CONCRETE)
    # End caps
    for sy, flip in ((-hl, False), (hl, True)):
        for i in range(1, n - 1):
            p0 = (prof[0][0], sy, prof[0][1])
            p1 = (prof[i][0], sy, prof[i][1])
            p2 = (prof[i + 1][0], sy, prof[i + 1][1])
            b.tri([p0, p2, p1] if flip else [p0, p1, p2], (0.42, 0.44, 0.47), MC_CONCRETE)
    # Glowing amber highway reflector tabs
    for ry in (-1.45, 0.0, 1.45):
        b.box(0.0, ry, 0.91, 0.16, 0.12, 0.10, (1.0, 0.62, 0.08), MC_EMISSIVE)
    return b.build_object(bake_ao=False)


def build_prop_guardrail(mat):
    """Corrugated galvanized W-beam mountain touge guardrail with I-beam posts & reflectors."""
    b = AssetBuilder('FZ_Prop_Guardrail', mat)
    length = 8.0
    for py in (-3.2, -1.0, 1.0, 3.2):
        b.box(0.0, py, 0.44, 0.14, 0.12, 0.88, (0.32, 0.36, 0.42), MC_METAL, skip_bottom=True)
    # Double-corrugated steel rail beam
    b.box(-0.08, 0.0, 0.68, 0.10, length, 0.16, (0.58, 0.64, 0.70), MC_METAL)
    b.box(-0.08, 0.0, 0.48, 0.10, length, 0.16, (0.52, 0.58, 0.64), MC_METAL)
    b.box(-0.04, 0.0, 0.58, 0.06, length, 0.10, (0.36, 0.40, 0.46), MC_METAL)
    # Emissive reflector delineators
    for ry in (-3.2, 0.0, 3.2):
        b.box(-0.15, ry, 0.68, 0.04, 0.22, 0.12, (1.0, 0.20, 0.22), MC_EMISSIVE)
        b.box(0.08, ry, 0.68, 0.04, 0.22, 0.12, (1.0, 0.82, 0.14), MC_EMISSIVE)
    return b.build_object(bake_ao=False)


def build_prop_container(mat):
    """Detailed corrugated ISO 40ft shipping container with corner castings & ribbed steel walls."""
    b = AssetBuilder('FZ_Prop_Container', mat)
    w, d, h = 2.6, 12.0, 2.65
    # Textured ribbed container shell (Atlas Q3 industrial steel)
    b.box(0, 0, h * 0.5, w, d, h, (0.88, 0.90, 0.94), MC_IND_FACADE,
          uv_rect=(0.0, 0.0, 0.5, 0.5), skip_bottom=True)
    # Corner castings & steel perimeter frame rails
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(sx * (w * 0.5), sy * (d * 0.5), h * 0.5, 0.22, 0.22, h + 0.06, (0.14, 0.17, 0.22), MC_METAL)
        b.box(sx * (w * 0.5), 0.0, h - 0.08, 0.18, d + 0.08, 0.18, (0.16, 0.19, 0.24), MC_METAL)
        b.box(sx * (w * 0.5), 0.0, 0.10, 0.18, d + 0.08, 0.18, (0.16, 0.19, 0.24), MC_METAL)
    # Corrugated vertical steel ribs along sides
    for ry in range(-5, 6):
        b.box(0.0, ry * 1.05, h * 0.5, w + 0.10, 0.22, h - 0.36, (0.78, 0.82, 0.86), MC_METAL)
    return b.build_object(bake_ao=False)


def build_prop_harbor_crane(mat):
    """Monumental 38m Kızıl Liman Ship-to-Shore (STS) port gantry crane landmark."""
    b = AssetBuilder('FZ_Prop_HarborCrane', mat)
    red = (0.78, 0.11, 0.15)
    dark_red = (0.55, 0.08, 0.11)
    steel = (0.20, 0.25, 0.31)
    yellow = (0.95, 0.72, 0.12)

    # 4 bogie wheel assemblies & yellow hazard bumpers
    for bx in (-9.0, 9.0):
        for by in (-10.5, 10.5):
            b.box(bx, by, 0.65, 2.8, 3.8, 1.3, steel, MC_METAL, skip_bottom=True)
            b.box(bx, by, 0.65, 2.9, 3.9, 0.28, yellow, MC_CONCRETE)
            # Tapered towering steel legs
            b.cylinder((bx, by, 1.3), (bx * 0.88, by * 0.92, 26.0), 0.92, 0.62, 6, red, MC_METAL)
        # Longitudinal portal tie beams + diagonal X-braces
        b.box(bx * 0.93, 0.0, 12.5, 1.1, 20.4, 1.0, red, MC_METAL)
        b.box(bx * 0.90, 0.0, 25.6, 1.4, 20.8, 1.5, dark_red, MC_METAL)
        b.cylinder((bx * 0.96, -9.8, 1.8), (bx * 0.92, 9.8, 12.5), 0.26, 0.26, 5, dark_red, MC_METAL)
        b.cylinder((bx * 0.96, 9.8, 1.8), (bx * 0.92, -9.8, 12.5), 0.26, 0.26, 5, dark_red, MC_METAL)
        b.cylinder((bx * 0.92, -9.8, 12.8), (bx * 0.89, 9.8, 25.0), 0.26, 0.26, 5, dark_red, MC_METAL)
        b.cylinder((bx * 0.92, 9.8, 12.8), (bx * 0.89, -9.8, 25.0), 0.26, 0.26, 5, dark_red, MC_METAL)

    # Transverse portal cross-beams
    for by in (-9.6, 9.6):
        b.box(0.0, by, 25.6, 17.5, 1.4, 1.5, dark_red, MC_METAL)

    # Machinery house & glowing blue-lit glass operator cab
    b.box(0.0, 0.0, 28.4, 11.5, 9.5, 4.0, dark_red, MC_METAL)
    b.box(5.0, 0.0, 25.2, 3.0, 3.0, 2.2, yellow, MC_METAL)
    b.box(5.0, 0.0, 25.2, 3.12, 2.6, 1.4, (0.42, 0.84, 1.0), MC_EMISSIVE)

    # 42m horizontal boom truss
    for dy in (-1.4, 1.4):
        b.box(-1.0, dy, 27.6, 42.0, 0.75, 1.05, red, MC_METAL)
    b.box(-1.0, 0.0, 29.2, 42.0, 0.95, 0.70, red, MC_METAL)
    for gx in range(-20, 21, 4):
        b.box(float(gx), 0.0, 28.4, 0.28, 3.0, 2.1, dark_red, MC_METAL)

    # Apex A-frame pylon & steel suspension forestay/backstay cables
    for dy in (-1.5, 1.5):
        b.cylinder((0.0, dy, 29.4), (0.0, dy * 0.65, 38.2), 0.52, 0.36, 6, red, MC_METAL)
        b.cylinder((0.0, dy * 0.65, 38.0), (-20.0, dy * 0.9, 28.2), 0.12, 0.12, 5, (0.50, 0.56, 0.64), MC_METAL)
        b.cylinder((0.0, dy * 0.65, 38.0), (18.0, dy * 0.9, 28.2), 0.12, 0.12, 5, (0.50, 0.56, 0.64), MC_METAL)
        # Glowing red aviation strobe lights at apex
        b.box(0.0, dy * 0.65, 38.65, 0.65, 0.65, 0.65, (1.0, 0.12, 0.16), MC_EMISSIVE)
    b.box(0.0, 0.0, 38.1, 1.2, 3.4, 0.65, dark_red, MC_METAL)

    # Suspended trolley, cables, yellow spreader & lifted container
    b.box(7.0, 0.0, 27.0, 3.2, 2.4, 0.75, steel, MC_METAL)
    for cx in (5.9, 8.1):
        for cy in (-1.0, 1.0):
            b.cylinder((cx, cy, 26.8), (cx, cy, 15.2), 0.06, 0.06, 4, (0.62, 0.68, 0.74), MC_METAL)
    b.box(7.0, 0.0, 15.0, 2.8, 12.2, 0.42, yellow, MC_METAL)
    b.box(7.0, 0.0, 13.4, 2.6, 12.0, 2.6, (0.08, 0.45, 0.72), MC_IND_FACADE, uv_rect=(0.0, 0.0, 0.5, 0.5))
    # Work floodlights shining down from boom underside
    for fx in (-12.0, 0.0, 12.0):
        b.box(fx, 0.0, 26.95, 1.1, 0.7, 0.16, (1.0, 0.86, 0.52), MC_EMISSIVE)
    return b.build_object(ao_dist=6.0)


def build_prop_harbor_railing(mat):
    """Coastal waterfront steel promenade bollard & twin-cable safety railing."""
    b = AssetBuilder('FZ_Prop_HarborRailing', mat)
    for py in (-4.0, -2.0, 0.0, 2.0, 4.0):
        b.cylinder((0, py, 0.0), (0, py, 1.05), 0.075, 0.065, 6, (0.36, 0.44, 0.52), MC_METAL, cap1=True)
    b.cylinder((0, -4.0, 1.04), (0, 4.0, 1.04), 0.05, 0.05, 6, (0.52, 0.60, 0.68), MC_METAL)
    b.cylinder((0, -4.0, 0.56), (0, 4.0, 0.56), 0.03, 0.03, 5, (0.45, 0.52, 0.60), MC_METAL)
    # Subtle warm promenade LED bollard cap
    b.box(0, 0.0, 1.12, 0.16, 0.16, 0.08, (1.0, 0.82, 0.46), MC_EMISSIVE)
    return b.build_object(bake_ao=False)


def build_prop_ramp(mat):
    """Sculpted steel-framed coastal stunt ramp with glowing amber chevron runway lights."""
    b = AssetBuilder('FZ_Prop_JumpRamp', mat)
    w, l, h = 11.0, 25.0, 3.4
    hw, hl = w * 0.5, l * 0.5
    # Sloped asphalt deck + side steel fascia girders
    b.quad([(-hw, -hl, 0.04), (hw, -hl, 0.04), (hw, hl, h), (-hw, hl, h)], (0.14, 0.17, 0.21), MC_CONCRETE)
    b.tri([(-hw, -hl, 0.04), (-hw, hl, h), (-hw, hl, 0.0)], (0.24, 0.29, 0.36), MC_METAL)
    b.tri([(hw, -hl, 0.04), (hw, hl, 0.0), (hw, hl, h)], (0.24, 0.29, 0.36), MC_METAL)
    b.quad([(-hw, hl, 0.0), (hw, hl, 0.0), (hw, hl, h), (-hw, hl, h)], (0.18, 0.22, 0.28), MC_METAL)
    # Glowing amber-cyan chevron light bars along ramp ascent
    for k in range(5):
        t = 0.18 + k * 0.18
        ry = -hl + l * t
        rz = 0.06 + h * t
        b.quad([(-hw + 1.2, ry, rz), (hw - 1.2, ry, rz), (hw - 1.2, ry + 0.55, rz + 0.08), (-hw + 1.2, ry + 0.55, rz + 0.08)],
               (1.0, 0.72, 0.12), MC_EMISSIVE)
    return b.build_object(bake_ao=False)


def generate_forza_city_kit():
    out_dir = REPO / 'dist' / 'assets' / 'city'
    out_dir.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = bpy.data.materials.new(name='M_Forza_City_Master')

    builders = [
        ('FZ_Tower_GlassApex', 'building', build_tower_glass_apex),
        ('FZ_Tower_MetroPlaza', 'building', build_tower_metro_plaza),
        ('FZ_Bldg_CoastalArtDeco', 'building', build_bldg_coastal_artdeco),
        ('FZ_Bldg_ModernLoft', 'building', build_bldg_modern_loft),
        ('FZ_Bldg_HarborTerminal', 'building', build_bldg_harbor_terminal),
        ('FZ_Bldg_ParkingDeck', 'building', build_bldg_parking_deck),
        ('FZ_Prop_CobraLamp', 'prop', build_prop_cobra_lamp),
        ('FZ_Prop_TrafficSignal', 'prop', build_prop_traffic_signal),
        ('FZ_Prop_HighwayGantry', 'prop', build_prop_highway_gantry),
        ('FZ_Prop_NeonBillboard', 'prop', build_prop_neon_billboard),
        ('FZ_Prop_TreeBoulevard', 'prop', build_prop_tree_boulevard),
        ('FZ_Prop_TreePine', 'prop', build_prop_tree_pine),
        ('FZ_Prop_BusShelter', 'prop', build_prop_bus_shelter),
        ('FZ_Prop_JerseyBarrier', 'prop', build_prop_jersey_barrier),
        ('FZ_Prop_Guardrail', 'prop', build_prop_guardrail),
        ('FZ_Prop_Container', 'prop', build_prop_container),
        ('FZ_Prop_HarborCrane', 'landmark', build_prop_harbor_crane),
        ('FZ_Prop_HarborRailing', 'prop', build_prop_harbor_railing),
        ('FZ_Prop_JumpRamp', 'road', build_prop_ramp),
    ]

    manifest = {
        'version': '2.0.0-forza',
        'generator': 'KIYI Blender 5.2 Forza Night City Master Pipeline',
        'assets': {},
        'summary': {'total_assets': len(builders), 'total_triangles': 0, 'total_vertices': 0},
    }

    objs = []
    for name, cat, fn in builders:
        obj = fn(mat)
        objs.append(obj)
        tris = len(obj.data.polygons)
        verts = len(obj.data.vertices)
        xs = [v.co.x for v in obj.data.vertices]
        ys = [v.co.y for v in obj.data.vertices]
        zs = [v.co.z for v in obj.data.vertices]
        bounds = [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3),
                  round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)]
        manifest['assets'][name] = {
            'category': cat,
            'triangles': tris,
            'vertices': verts,
            'bounds': bounds,
            'dimensions': [round(bounds[3] - bounds[0], 2),
                           round(bounds[4] - bounds[1], 2),
                           round(bounds[5] - bounds[2], 2)],
        }
        manifest['summary']['total_triangles'] += tris
        manifest['summary']['total_vertices'] += verts
        print(f'  Built {name:24s} | {tris:4d} tris | {verts:4d} verts | dim={manifest["assets"][name]["dimensions"]}')

    manifest_path = out_dir / 'forza_city_manifest.json'
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding='utf-8')

    glb_path = out_dir / 'forza_city_kit.glb'
    for o in objs:
        o.select_set(True)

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
    print(f'SUCCESS: Exported {glb_path} ({os.path.getsize(glb_path) / 1024:.1f} KB) | '
          f'{manifest["summary"]["total_triangles"]} total tris across {len(builders)} bespoke Forza assets')


if __name__ == '__main__':
    generate_forza_city_kit()
