"""KIYI 2.1 — Blender 5.2 High-Craft Forza Vehicle Remastering Pipeline.

Imports the 3 hero GLTF vehicles (Phoenix 455 '71, 2019 Ford GT Heritage,
2018 Audi e-tron Vision GT), cleans topology with smart exterior-weighted
decimation, preserves razor-sharp 38-deg split normals, computes true 3D
BVHTree raytraced per-vertex ambient occlusion, assigns explicit PBR material
IDs (0..15), embeds static non-spinning Brembo brake calipers in wheel wells,
and sculpts bespoke concave forged motorsport wheels for each vehicle.

Outputs:
  scripts/remastered_vehicles.json
  dist/assets/vehicles/forza_vehicles_showcase.glb
  (optional) verification render PNG via --render <path>
"""

import base64
import json
import math
import os
import struct
from pathlib import Path

import bmesh
import bpy
import mathutils
from mathutils.bvhtree import BVHTree

REPO = Path(__file__).resolve().parent.parent

# PBR Material IDs shared with models.js & renderer.js
MAT_PAINT = 0       # Primary selectable automotive metallic clearcoat
MAT_STRIPE = 1      # Secondary livery / racing stripe metallic clearcoat
MAT_GLASS = 2       # Tinted obsidian automotive glass
MAT_CHROME = 3      # Mirror-polished chrome / exhaust / badges
MAT_CARBON = 4      # Woven satin clearcoat carbon fiber
MAT_HEADLIGHT = 5   # HDR xenon/LED white-blue emissive headlight
MAT_TAILLIGHT = 6   # HDR crimson LED emissive taillight
MAT_BLINKER = 7     # HDR amber DRL / side-marker / turn signal
MAT_RUBBER = 8      # Matte tire rubber / underbody chassis
MAT_ALLOY = 9       # Forged metallic wheel spokes (tier-tinted)
MAT_RIM_LIP = 10    # Polished stepped outer barrel lip / lug nuts
MAT_CALIPER = 11    # Anodized painted 6-piston Brembo caliper
MAT_ROTOR = 12      # Drilled ventilated steel/ceramic brake disc
MAT_INTERIOR = 13   # Matte dark cabin interior / deep grille mesh
MAT_REVERSE = 14    # White reverse light lens
MAT_PLATE = 15      # License plate


def fibonacci_hemisphere(n=14):
    """Deterministic cosine-weighted-ish hemisphere sample directions around +Z."""
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = (i + 0.5) / n
        z = 0.18 + 0.82 * z  # avoid grazing self-hits
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(mathutils.Vector((math.cos(theta) * r, math.sin(theta) * r, z)).normalized())
    return dirs


HEMI_SAMPLES = fibonacci_hemisphere(14)


def ortho_basis(n):
    up = mathutils.Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else mathutils.Vector((1.0, 0.0, 0.0))
    t = up.cross(n).normalized()
    b = n.cross(t).normalized()
    return t, b


def bake_vertex_ao(verts_k, norms_k, tris, max_dist=1.15, bias=0.014, ground_y=0.0):
    """Compute true raytraced ambient occlusion in KIYI coords (Y-up) using BVHTree."""
    bm_verts = [mathutils.Vector(v) for v in verts_k]
    bm_polys = [(t[0], t[1], t[2]) for t in tris]
    bvh = BVHTree.FromPolygons(bm_verts, bm_polys, all_triangles=True)

    # Deduplicate AO queries by rounded (pos, normal) to keep bake ~1-2s per car
    cache = {}
    ao_out = [255] * len(verts_k)
    for i, (pos, nrm) in enumerate(zip(verts_k, norms_k)):
        key = (
            int(pos[0] * 120),
            int(pos[1] * 120),
            int(pos[2] * 120),
            int(nrm[0] * 6),
            int(nrm[1] * 6),
            int(nrm[2] * 6),
        )
        cached = cache.get(key)
        if cached is not None:
            ao_out[i] = cached
            continue
        nv = mathutils.Vector(nrm)
        if nv.length_squared < 1e-6:
            ao_out[i] = 255
            cache[key] = 255
            continue
        nv.normalize()
        pv = mathutils.Vector(pos) + nv * bias
        t_vec, b_vec = ortho_basis(nv)
        occ = 0.0
        for s in HEMI_SAMPLES:
            d = (t_vec * s.x + b_vec * s.y + nv * s.z).normalized()
            hit_loc, _, _, hit_dist = bvh.ray_cast(pv, d, max_dist)
            if hit_loc is not None:
                occ += (1.0 - hit_dist / max_dist) * 0.88
            elif d.y < -0.05:
                # Ground plane bounce occlusion
                ty = (ground_y - pv.y) / d.y
                if 0.0 < ty < max_dist * 1.1:
                    occ += (1.0 - ty / (max_dist * 1.1)) * 0.52
        vis = 1.0 - (occ / len(HEMI_SAMPLES))
        # Subtle upward sky-facing boost + vertical height lift so top panels gleam
        height_factor = min(1.0, max(0.0, (pos[1] - 0.06) / 0.55))
        vis = vis * (0.68 + 0.32 * height_factor)
        vis = max(0.24, min(1.0, vis * 1.12))
        val = round(vis * 255)
        cache[key] = val
        ao_out[i] = val
    return ao_out


def add_angle_split_normals(mesh, angle_deg=38.0):
    """Weld UV-seam duplicates (scale-invariant), smooth shade, and split true hard creases."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if len(bm.verts) > 0:
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        diag = math.sqrt((max(xs) - min(xs)) ** 2 + (max(ys) - min(ys)) ** 2 + (max(zs) - min(zs)) ** 2)
        weld = max(1e-7, diag * 0.00012)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    thresh = math.radians(angle_deg)
    sharp_edges = []
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            f0, f1 = e.link_faces
            if f0.material_index != f1.material_index or e.calc_face_angle(0.0) > thresh:
                sharp_edges.append(e)
    if sharp_edges:
        bmesh.ops.split_edges(bm, edges=sharp_edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def safe_decimate(obj, ratio):
    if ratio >= 0.99 or len(obj.data.polygons) < 40:
        return
    mod = obj.modifiers.new('Decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='Decimate')
    obj.select_set(False)


def add_static_caliper(verts, norms, tris, vmap, cx, cy, cz, side, radius, is_front):
    """Add sculpted static 6-piston Brembo brake caliper inside wheel well."""
    # side: -1 left, +1 right. Positioned toward rear of front rotor, front of rear rotor
    z_dir = 1.0 if is_front else -1.0
    r_in = radius * 0.44
    r_out = radius * 0.69
    x_center = cx + side * 0.045
    hw = 0.052
    angles = [-0.42, -0.14, 0.14, 0.42]

    def push_tri(a, b, c, mat_id):
        ab = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        ac = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
        nx = ab[1] * ac[2] - ab[2] * ac[1]
        ny = ab[2] * ac[0] - ab[0] * ac[2]
        nz = ab[0] * ac[1] - ab[1] * ac[0]
        nl = math.hypot(nx, ny, nz) or 1.0
        n = (nx / nl, ny / nl, nz / nl)
        ids = []
        for p in (a, b, c):
            key = (round(p[0] * 1000), round(p[1] * 1000), round(p[2] * 1000),
                   round(n[0] * 32), round(n[1] * 32), round(n[2] * 32), mat_id)
            idx = vmap.get(key)
            if idx is None:
                idx = len(verts)
                vmap[key] = idx
                verts.append(p)
                norms.append(n)
            ids.append(idx)
        tris.append((ids[0], ids[1], ids[2], mat_id))

    def push_quad(a, b, c, d, mat_id):
        push_tri(a, b, c, mat_id)
        push_tri(a, c, d, mat_id)

    for k in range(len(angles) - 1):
        a0, a1 = angles[k], angles[k + 1]
        p_in0 = (cy + math.sin(a0) * r_in, cz + z_dir * math.cos(a0) * r_in)
        p_in1 = (cy + math.sin(a1) * r_in, cz + z_dir * math.cos(a1) * r_in)
        p_out0 = (cy + math.sin(a0) * r_out, cz + z_dir * math.cos(a0) * r_out)
        p_out1 = (cy + math.sin(a1) * r_out, cz + z_dir * math.cos(a1) * r_out)
        xl, xr = x_center - hw, x_center + hw
        # Outer arc face
        push_quad((xl, *p_out0), (xr, *p_out0), (xr, *p_out1), (xl, *p_out1), MAT_CALIPER)
        # Side faces
        push_quad((xl, *p_in0), (xl, *p_out0), (xl, *p_out1), (xl, *p_in1), MAT_CALIPER)
        push_quad((xr, *p_in1), (xr, *p_out1), (xr, *p_out0), (xr, *p_in0), MAT_CALIPER)
    # End caps
    for ang, flip in ((angles[0], False), (angles[-1], True)):
        pi = (cy + math.sin(ang) * r_in, cz + z_dir * math.cos(ang) * r_in)
        po = (cy + math.sin(ang) * r_out, cz + z_dir * math.cos(ang) * r_out)
        xl, xr = x_center - hw, x_center + hw
        if not flip:
            push_quad((xl, *pi), (xr, *pi), (xr, *po), (xl, *po), MAT_CALIPER)
        else:
            push_quad((xr, *pi), (xl, *pi), (xl, *po), (xr, *po), MAT_CALIPER)


def build_forza_wheel(style, radius, width):
    """Sculpt a high-craft concave forged motorsport wheel in KIYI wheel local coords.

    Convention (matches renderer.js drawVehicle):
      - Axle along X axis
      - Outward wheel face points toward -X
      - Radius in Y-Z plane, centered at (0, 0, 0)
    """
    verts = []
    norms = []
    tris = []
    vmap = {}

    def add_v(p, n, mat_id):
        nl = math.hypot(n[0], n[1], n[2]) or 1.0
        nn = (n[0] / nl, n[1] / nl, n[2] / nl)
        key = (
            round(p[0] * 1000),
            round(p[1] * 1000),
            round(p[2] * 1000),
            round(nn[0] * 24),
            round(nn[1] * 24),
            round(nn[2] * 24),
            mat_id,
        )
        idx = vmap.get(key)
        if idx is None:
            idx = len(verts)
            vmap[key] = idx
            verts.append(p)
            norms.append(nn)
        return idx

    def emit_lathe(profile, segs, mat_id, smooth_profile=True):
        """Revolve list of (x, r) points around X axis (outward normal computed automatically)."""
        ring_verts = []
        # Compute 2D profile normals
        pn = []
        for j in range(len(profile)):
            j0 = max(0, j - 1)
            j1 = min(len(profile) - 1, j + 1)
            dx = profile[j1][0] - profile[j0][0]
            dr = profile[j1][1] - profile[j0][1]
            # Outward normal for clockwise traversal from outer bead over tread to inner bead
            nx, nr = -dr, dx
            ln = math.hypot(nx, nr) or 1.0
            pn.append((nx / ln, nr / ln))

        for j in range(len(profile) - 1):
            x0, r0 = profile[j]
            x1, r1 = profile[j + 1]
            if not smooth_profile:
                dx, dr = x1 - x0, r1 - r0
                ln = math.hypot(dx, dr) or 1.0
                n0x = n1x = -dr / ln
                n0r = n1r = dx / ln
            else:
                n0x, n0r = pn[j]
                n1x, n1r = pn[j + 1]
            for i in range(segs):
                a0 = 2.0 * math.pi * i / segs
                a1 = 2.0 * math.pi * (i + 1) / segs
                c0, s0 = math.cos(a0), math.sin(a0)
                c1, s1 = math.cos(a1), math.sin(a1)
                p00 = (x0, s0 * r0, c0 * r0)
                p01 = (x0, s1 * r0, c1 * r0)
                p10 = (x1, s0 * r1, c0 * r1)
                p11 = (x1, s1 * r1, c1 * r1)
                v00 = add_v(p00, (n0x, s0 * n0r, c0 * n0r), mat_id)
                v01 = add_v(p01, (n0x, s1 * n0r, c1 * n0r), mat_id)
                v10 = add_v(p10, (n1x, s0 * n1r, c0 * n1r), mat_id)
                v11 = add_v(p11, (n1x, s1 * n1r, c1 * n1r), mat_id)
                tris.append((v00, v10, v11, mat_id))
                tris.append((v00, v11, v01, mat_id))
        return ring_verts

    def add_box_local(cx, cy, cz, sx, sy, sz, mat_id, rot_x=0.0):
        """Emit an oriented box in wheel local space, rotated around X axle."""
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        ca, sa = math.cos(rot_x), math.sin(rot_x)

        def xf(lx, ly, lz):
            rx = cx + lx
            ry = cy + ly * ca - lz * sa
            rz = cz + ly * sa + lz * ca
            return (rx, ry, rz)

        def xfn(lx, ly, lz):
            return (lx, ly * ca - lz * sa, ly * sa + lz * ca)

        faces = [
            ((-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz), (-1, 0, 0)),
            ((hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz), (1, 0, 0)),
            ((-hx, hy, -hz), (-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (0, 1, 0)),
            ((-hx, -hy, hz), (-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (0, -1, 0)),
            ((-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz), (0, 0, 1)),
            ((hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz), (0, 0, -1)),
        ]
        for p0, p1, p2, p3, fn in faces:
            nn = xfn(*fn)
            i0 = add_v(xf(*p0), nn, mat_id)
            i1 = add_v(xf(*p1), nn, mat_id)
            i2 = add_v(xf(*p2), nn, mat_id)
            i3 = add_v(xf(*p3), nn, mat_id)
            tris.append((i0, i1, i2, mat_id))
            tris.append((i0, i2, i3, mat_id))

    def add_spoke(angle, r0, r1, x0, x1, w0, w1, depth, mat_id, lean=0.0):
        """Emit a tapered concave forged spoke from (x0, r0) to (x1, r1)."""
        a0 = angle
        a1 = angle + lean
        c0, s0 = math.cos(a0), math.sin(a0)
        c1, s1 = math.cos(a1), math.sin(a1)
        t0y, t0z = c0, -s0
        t1y, t1z = c1, -s1

        def pt(x, r, s, c, ty, tz, tw):
            return (x, s * r + ty * tw, c * r + tz * tw)

        fl0 = pt(x0, r0, s0, c0, t0y, t0z, -w0 * 0.5)
        fr0 = pt(x0, r0, s0, c0, t0y, t0z, w0 * 0.5)
        fl1 = pt(x1, r1, s1, c1, t1y, t1z, -w1 * 0.5)
        fr1 = pt(x1, r1, s1, c1, t1y, t1z, w1 * 0.5)
        bl0 = pt(x0 + depth, r0, s0, c0, t0y, t0z, -w0 * 0.42)
        br0 = pt(x0 + depth, r0, s0, c0, t0y, t0z, w0 * 0.42)
        bl1 = pt(x1 + depth, r1, s1, c1, t1y, t1z, -w1 * 0.42)
        br1 = pt(x1 + depth, r1, s1, c1, t1y, t1z, w1 * 0.42)

        def q(a, b, c, d):
            ab = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
            ac = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
            n = (
                ab[1] * ac[2] - ab[2] * ac[1],
                ab[2] * ac[0] - ab[0] * ac[2],
                ab[0] * ac[1] - ab[1] * ac[0],
            )
            ia, ib, ic, id_ = add_v(a, n, mat_id), add_v(b, n, mat_id), add_v(c, n, mat_id), add_v(d, n, mat_id)
            tris.append((ia, ib, ic, mat_id))
            tris.append((ia, ic, id_, mat_id))

        # Outward concave face (-X)
        q(fl0, fl1, fr1, fr0)
        # Side facets (beveled feel catching rim light)
        q(bl0, bl1, fl1, fl0)
        q(fr0, fr1, br1, br0)
        # Back face (+X)
        q(br0, br1, bl1, bl0)

    hw = width * 0.5
    segs = 32
    rim_r = radius * (0.64 if style == 'phoenix' else (0.75 if style == 'ford_gt' else 0.77))
    bulge = hw * (1.06 if style == 'phoenix' else 1.03)

    # 1. Tire carcass profile (revolved from outer rim bead -> sidewall -> tread -> inner bead)
    tire_profile = [
        (-hw * 0.90, rim_r * 0.99),
        (-hw * 0.98, rim_r + (radius - rim_r) * 0.14),
        (-bulge, rim_r + (radius - rim_r) * 0.48),
        (-hw * 0.96, radius * 0.965),
        (-hw * 0.80, radius * 0.998),
        (-hw * 0.32, radius),
        (hw * 0.32, radius),
        (hw * 0.80, radius * 0.998),
        (hw * 0.96, radius * 0.965),
        (bulge, rim_r + (radius - rim_r) * 0.48),
        (hw * 0.90, rim_r * 0.98),
    ]
    emit_lathe(tire_profile, segs, MAT_RUBBER, smooth_profile=True)

    # 2. Outer stepped polished rim lip & deep dish barrel
    dish = hw * (0.58 if style == 'phoenix' else (0.34 if style == 'ford_gt' else 0.28))
    lip_profile = [
        (-hw * 0.93, rim_r * 1.01),
        (-hw * 0.95, rim_r * 0.97),
        (-hw * 0.88, rim_r * 0.92),
        (-hw * 0.90 + dish, rim_r * 0.89),
    ]
    emit_lathe(lip_profile, segs, MAT_RIM_LIP, smooth_profile=False)

    # 3. Dark inner recessed barrel (gives huge depth contrast behind spokes!)
    barrel_profile = [
        (-hw * 0.90 + dish, rim_r * 0.89),
        (hw * 0.86, rim_r * 0.85),
        (hw * 0.88, rim_r * 0.98),
    ]
    emit_lathe(barrel_profile, 24, MAT_CARBON, smooth_profile=False)

    # 4. Ventilated steel brake rotor disc (recessed behind spokes)
    rx = -hw * 0.14
    r_disc = rim_r * 0.82
    r_hat = rim_r * 0.36
    for i in range(24):
        a0 = 2.0 * math.pi * i / 24
        a1 = 2.0 * math.pi * (i + 1) / 24
        c0, s0, c1, s1 = math.cos(a0), math.sin(a0), math.cos(a1), math.sin(a1)
        n_out = (-1.0, 0.0, 0.0)
        v0 = add_v((rx, s0 * r_hat, c0 * r_hat), n_out, MAT_ROTOR)
        v1 = add_v((rx, s0 * r_disc, c0 * r_disc), n_out, MAT_ROTOR)
        v2 = add_v((rx, s1 * r_disc, c1 * r_disc), n_out, MAT_ROTOR)
        v3 = add_v((rx, s1 * r_hat, c1 * r_hat), n_out, MAT_ROTOR)
        tris.append((v0, v1, v2, MAT_ROTOR))
        tris.append((v0, v2, v3, MAT_ROTOR))
        # Subtle back face so wheel is never hollow from underneath
        nb = (1.0, 0.0, 0.0)
        b0 = add_v((hw * 0.55, s0 * 0.02, c0 * 0.02), nb, MAT_RUBBER)
        b1 = add_v((hw * 0.55, s1 * r_disc, c1 * r_disc), nb, MAT_RUBBER)
        b2 = add_v((hw * 0.55, s0 * r_disc, c0 * r_disc), nb, MAT_RUBBER)
        tris.append((b0, b1, b2, MAT_RUBBER))

    # 5. Center hub cone & centerlock / lug nuts
    hub_x = -hw * (0.48 if style == 'phoenix' else 0.52)
    hub_r = rim_r * 0.28
    hub_profile = [
        (hub_x - 0.025, 0.015),
        (hub_x - 0.02, hub_r * 0.48),
        (hub_x + 0.005, hub_r * 0.62),
        (hub_x + 0.02, hub_r),
        (rx, r_hat),
    ]
    emit_lathe(hub_profile, 20, MAT_ALLOY, smooth_profile=False)

    # Center cap accent
    cap_mat = MAT_CALIPER if style == 'audi_etron' else MAT_RIM_LIP
    for i in range(12):
        a0 = 2.0 * math.pi * i / 12
        a1 = 2.0 * math.pi * (i + 1) / 12
        vc = add_v((hub_x - 0.032, 0.0, 0.0), (-1, 0, 0), cap_mat)
        v1 = add_v((hub_x - 0.026, math.sin(a0) * hub_r * 0.36, math.cos(a0) * hub_r * 0.36), (-1, 0, 0), cap_mat)
        v2 = add_v((hub_x - 0.026, math.sin(a1) * hub_r * 0.36, math.cos(a1) * hub_r * 0.36), (-1, 0, 0), cap_mat)
        tris.append((vc, v1, v2, cap_mat))

    # 5 chrome lug bolts around hub
    for k in range(5):
        ang = 2.0 * math.pi * k / 5.0
        lr = hub_r * 0.66
        add_box_local(hub_x - 0.008, math.sin(ang) * lr, math.cos(ang) * lr, 0.026, 0.016, 0.016, MAT_CHROME, ang)

    # 6. Signature bespoke spokes per vehicle!
    spoke_x_in = hub_x + 0.01
    spoke_x_out = -hw * 0.90 + dish - 0.012
    if style == 'phoenix':
        # Classic deep-dish 5-spoke American Torq-Thrust muscle mag
        for k in range(5):
            a = 2.0 * math.pi * k / 5.0
            add_spoke(a, hub_r * 0.85, rim_r * 0.90, spoke_x_in, spoke_x_out, 0.048, 0.034, 0.030, MAT_ALLOY)
    elif style == 'ford_gt':
        # Supercar concave 10-spoke Y-split forged motorsport rim
        for k in range(5):
            base_a = 2.0 * math.pi * k / 5.0
            # Inner stem + twin Y forks
            add_spoke(base_a, hub_r * 0.82, rim_r * 0.50, spoke_x_in, (spoke_x_in + spoke_x_out) * 0.52,
                      0.032, 0.036, 0.026, MAT_ALLOY, lean=0.0)
            for sgn in (-1.0, 1.0):
                add_spoke(base_a + sgn * 0.055, rim_r * 0.45, rim_r * 0.91,
                          (spoke_x_in + spoke_x_out) * 0.50, spoke_x_out,
                          0.022, 0.017, 0.024, MAT_ALLOY, lean=sgn * 0.24)
    else:
        # Audi e-tron Vision GT directional 5-twin-spoke aero-turbine forged rim
        for k in range(5):
            base_a = 2.0 * math.pi * k / 5.0
            add_spoke(base_a - 0.09, hub_r * 0.80, rim_r * 0.91,
                      spoke_x_in, spoke_x_out, 0.032, 0.026, 0.025, MAT_ALLOY, lean=0.22)
            add_spoke(base_a + 0.11, hub_r * 0.80, rim_r * 0.91,
                      spoke_x_in, spoke_x_out, 0.020, 0.015, 0.022, MAT_RIM_LIP, lean=0.22)

    # Bake subtle AO on wheel (darkens inner barrel & behind spokes for real depth!)
    ao = []
    for (vx, vy, vz), (nx, ny, nz) in zip(verts, norms):
        rr = math.hypot(vy, vz) / max(radius, 0.01)
        depth_t = max(0.0, min(1.0, (-vx + hw * 0.5) / (width * 0.9)))
        val = 0.48 + 0.34 * depth_t + 0.22 * min(1.0, rr)
        ao.append(round(max(0.28, min(1.0, val)) * 255))
    return verts, norms, ao, tris


def pack_geometry(verts, norms, ao, tris):
    vbytes = bytearray()
    for x, y, z in verts:
        ix = max(-32767, min(32767, round(x * 1000.0)))
        iy = max(-32767, min(32767, round(y * 1000.0)))
        iz = max(-32767, min(32767, round(z * 1000.0)))
        vbytes.extend(struct.pack('<hhh', ix, iy, iz))

    nbytes = bytearray()
    for nx, ny, nz in norms:
        nl = math.hypot(nx, ny, nz) or 1.0
        nbytes.extend(struct.pack(
            '<bbb',
            max(-127, min(127, round(nx / nl * 127.0))),
            max(-127, min(127, round(ny / nl * 127.0))),
            max(-127, min(127, round(nz / nl * 127.0))),
        ))

    abytes = bytes(ao)

    tbytes = bytearray()
    for i0, i1, i2, mat_id in tris:
        tbytes.extend(struct.pack('<HHHB', i0, i1, i2, mat_id))

    xs = [v[0] for v in verts]
    ys = [v[1] for v in verts]
    zs = [v[2] for v in verts]
    return {
        'bounds': [round(min(xs), 3), round(max(xs), 3),
                   round(min(ys), 3), round(max(ys), 3),
                   round(min(zs), 3), round(max(zs), 3)],
        'vcount': len(verts),
        'tcount': len(tris),
        'verts': base64.b64encode(vbytes).decode('ascii'),
        'norms': base64.b64encode(nbytes).decode('ascii'),
        'ao': base64.b64encode(abytes).decode('ascii'),
        'tris': base64.b64encode(tbytes).decode('ascii'),
    }


def extract_objects_to_kiyi(obj_list, coord_fn, norm_fn, mat_fn, angle_deg=36.0):
    """Extract triangles from Blender objects with crisp split normals and material IDs."""
    verts = []
    norms = []
    tris = []
    vmap = {}

    for obj in obj_list:
        mesh = obj.data
        if len(mesh.polygons) == 0:
            continue
        add_angle_split_normals(mesh, angle_deg=angle_deg)
        mesh.calc_loop_triangles()
        mw = obj.matrix_world
        m3 = mw.to_3x3().inverted_safe().transposed()
        uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None

        for tri in mesh.loop_triangles:
            mat_name = ''
            if tri.material_index < len(obj.material_slots):
                slot_mat = obj.material_slots[tri.material_index].material
                if slot_mat:
                    mat_name = slot_mat.name

            kpts = []
            knrms = []
            uvs = []
            for l_idx in tri.loops:
                loop = mesh.loops[l_idx]
                v = mesh.vertices[loop.vertex_index]
                wc = mw @ v.co
                kp = coord_fn(wc)
                ln = (m3 @ v.normal)
                if ln.length_squared > 1e-8:
                    ln.normalize()
                else:
                    ln = mathutils.Vector((0.0, 0.0, 1.0))
                kn = norm_fn(ln)
                kpts.append(kp)
                knrms.append(kn)
                if uv_layer:
                    uv = uv_layer[l_idx].uv
                    uvs.append((uv[0], uv[1]))

            # Skip degenerate triangles
            ax, ay, az = kpts[1][0] - kpts[0][0], kpts[1][1] - kpts[0][1], kpts[1][2] - kpts[0][2]
            bx, by, bz = kpts[2][0] - kpts[0][0], kpts[2][1] - kpts[0][1], kpts[2][2] - kpts[0][2]
            cx = ay * bz - az * by
            cy = az * bx - ax * bz
            cz = ax * by - ay * bx
            if cx * cx + cy * cy + cz * cz < 1e-11:
                continue

            mat_id = mat_fn(obj.name, mat_name, kpts, knrms, uvs)
            if mat_id is None:
                continue

            # Ensure triangle winding agrees with average vertex normal (flip if coord map mirrors)
            avg_n = (
                knrms[0][0] + knrms[1][0] + knrms[2][0],
                knrms[0][1] + knrms[1][1] + knrms[2][1],
                knrms[0][2] + knrms[1][2] + knrms[2][2],
            )
            if cx * avg_n[0] + cy * avg_n[1] + cz * avg_n[2] < 0.0:
                kpts = [kpts[0], kpts[2], kpts[1]]
                knrms = [knrms[0], knrms[2], knrms[1]]

            ids = []
            for kp, kn in zip(kpts, knrms):
                key = (
                    round(kp[0] * 1000.0),
                    round(kp[1] * 1000.0),
                    round(kp[2] * 1000.0),
                    round(kn[0] * 20.0),
                    round(kn[1] * 20.0),
                    round(kn[2] * 20.0),
                    mat_id,
                )
                idx = vmap.get(key)
                if idx is None:
                    idx = len(verts)
                    vmap[key] = idx
                    verts.append(kp)
                    norms.append(kn)
                ids.append(idx)
            tris.append((ids[0], ids[1], ids[2], mat_id))
    return verts, norms, tris, vmap


def remaster_phoenix():
    print('=== Remastering PHOENIX 455 \'71 ===')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf = REPO / 'cars' / 'phoenix_455_71_-_low_poly_model' / 'scene.gltf'
    bpy.ops.import_scene.gltf(filepath=str(gltf))

    wheel_names = {o.name for o in bpy.data.objects if 'WheelStock' in o.name or 'CaliperStock' in o.name}
    body_objs = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in wheel_names]

    # Measure exact front/rear wheel centers from stock GLTF wheels
    def wcenter(sub):
        o = next((x for x in bpy.data.objects if sub in x.name and x.type == 'MESH'), None)
        if not o:
            return None
        pts = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
        return (
            sum(p.x for p in pts) / 8.0,
            sum(p.y for p in pts) / 8.0,
            sum(p.z for p in pts) / 8.0,
            (max(p.z for p in pts) - min(p.z for p in pts)) * 0.5,
        )

    fl = wcenter('WheelStock_FL')
    rl = wcenter('WheelStock_RL')
    print(f'  Stock wheels FL={fl} RL={rl}')

    # Smart exterior-weighted cleanup: drop deep inner hood clutter, simplify hidden interior
    for o in body_objs:
        if 'Interior' in o.name and len(o.data.polygons) > 1200:
            safe_decimate(o, 0.35)
        elif 'Suspension' in o.name or 'Hood_Inner' in o.name:
            safe_decimate(o, 0.25)
        elif 'Bottom' in o.name and len(o.data.polygons) > 1200:
            safe_decimate(o, 0.45)

    def to_kiyi(co):
        return (-co.y, co.z, -co.x)

    def n_to_kiyi(ln):
        return (-ln.y, ln.z, -ln.x)

    def classify(oname, mname, kpts, knrms, uvs):
        avg_x = (kpts[0][0] + kpts[1][0] + kpts[2][0]) / 3.0
        avg_y = (kpts[0][1] + kpts[1][1] + kpts[2][1]) / 3.0
        avg_z = (kpts[0][2] + kpts[1][2] + kpts[2][2]) / 3.0
        if 'Headlights_glass' in oname or 'Headlights_Glass' in oname:
            return MAT_HEADLIGHT
        if 'Taillights_Glass' in oname:
            return MAT_TAILLIGHT
        if 'Headlights' in oname:
            return MAT_HEADLIGHT
        if 'Brakelights' in oname:
            return MAT_TAILLIGHT
        if 'Blinkers' in oname:
            return MAT_BLINKER
        if 'Reverse' in oname:
            return MAT_REVERSE
        if 'Bodymat' in mname:
            # Iconic twin classic muscle racing stripes down hood, roof & decklid
            if avg_y > 0.62 and -2.35 < avg_z < 2.38:
                ax = abs(avg_x)
                if 0.045 < ax < 0.235 and abs(knrms[0][1]) > 0.45:
                    return MAT_STRIPE
            return MAT_PAINT
        if 'Transperent' in mname:
            return MAT_GLASS
        if 'Badges' in oname or 'Bumper_rear' in oname:
            return MAT_CHROME
        if 'Numberplates' in mname:
            return MAT_PLATE
        if 'Interiors' in mname or 'Steering' in oname:
            return MAT_INTERIOR
        if 'BOTTOM' in mname:
            # Exhaust tips / rear chrome lower trim / front grille chrome highlight
            if avg_z < -2.28 and 0.30 < avg_y < 0.65:
                return MAT_CHROME
            if avg_z > 2.35 and 0.24 < avg_y < 0.40 and abs(avg_x) > 0.40:
                return MAT_CHROME
            return MAT_CARBON if avg_y < 0.30 else MAT_INTERIOR
        return MAT_INTERIOR

    verts, norms, tris, vmap = extract_objects_to_kiyi(body_objs, to_kiyi, n_to_kiyi, classify, angle_deg=34.0)

    # Slight extra rear LED strip inset & quad headlight core brightness preserved via MAT_HEADLIGHT/MAT_TAILLIGHT
    spec = {
        'length': 4.82,
        'width': 1.02,
        'roof': 1.33,
        'radius': 0.334,
        'track': 1.74,
        'front': -1.50,
        'rear': 1.24,
    }
    for side in (-1.0, 1.0):
        add_static_caliper(verts, norms, tris, vmap, side * spec['track'] * 0.5, spec['radius'] + 0.02, spec['front'], side, spec['radius'], True)
        add_static_caliper(verts, norms, tris, vmap, side * spec['track'] * 0.5, spec['radius'] + 0.02, spec['rear'], side, spec['radius'], False)

    ao = bake_vertex_ao(verts, norms, tris, max_dist=1.1)
    w_verts, w_norms, w_ao, w_tris = build_forza_wheel('phoenix', spec['radius'], 0.29)
    print(f'  Phoenix final: body={len(verts)}v/{len(tris)}t, wheel={len(w_verts)}v/{len(w_tris)}t')
    return {
        'spec': spec,
        'body': pack_geometry(verts, norms, ao, tris),
        'wheel': pack_geometry(w_verts, w_norms, w_ao, w_tris),
    }


def remaster_ford_gt():
    print('=== Remastering 2019 FORD GT HERITAGE EDITION ===')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf = REPO / 'cars' / '2019_ford_gt_heritage_edition' / 'scene.gltf'
    bpy.ops.import_scene.gltf(filepath=str(gltf))

    S = 100.0
    body_objs = []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            continue
        if any(k in o.name for k in ('Icosphere', 'Wheel', 'polySurface', 'Calliper', 'Brake', 'SeatBelt')):
            continue
        wc_all = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
        if any(abs(v[i]) > 0.05 for v in wc_all for i in range(3)):
            continue
        # Drop inner duplicate glass shell to prevent z-fighting & waste
        if 'WindowInside' in o.name:
            continue
        body_objs.append(o)

    # Smart exterior-weighted decimation: KEEP exterior body paint & orange stripe lush and smooth!
    for o in body_objs:
        pcount = len(o.data.polygons)
        nm = o.name
        if 'ORANGE_PAINT' in nm:
            safe_decimate(o, 0.72)
        elif 'Paint_Material' in nm:
            safe_decimate(o, 0.34)
        elif 'Window_Geo' in nm:
            safe_decimate(o, 0.75)
        elif 'Kit1_Carbon1_' in nm:
            safe_decimate(o, 0.28)
        elif 'Kit1_Carbon1M' in nm:
            safe_decimate(o, 0.16)
        elif 'Kit1_Coloured' in nm:
            safe_decimate(o, 0.18)
        elif 'Light_Geo' in nm:
            safe_decimate(o, 0.16)
        elif 'Engine_Geo' in nm:
            safe_decimate(o, 0.08)
        elif 'Interior_Geo' in nm:
            safe_decimate(o, 0.04)
        elif 'InteriorTilling' in nm:
            safe_decimate(o, 0.08)
        elif pcount > 2000:
            safe_decimate(o, 0.25)

    def to_kiyi(co):
        return (-co.x * S, co.z * S, co.y * S)

    def n_to_kiyi(ln):
        return (-ln.x, ln.z, ln.y)

    def classify(oname, mname, kpts, knrms, uvs):
        avg_x = (kpts[0][0] + kpts[1][0] + kpts[2][0]) / 3.0
        avg_y = (kpts[0][1] + kpts[1][1] + kpts[2][1]) / 3.0
        avg_z = (kpts[0][2] + kpts[1][2] + kpts[2][2]) / 3.0
        if 'ORANGE_PAINT' in mname or 'ORANGE_PAINT' in oname:
            return MAT_STRIPE
        if 'RED_GLASS' in mname or 'RED_GLASS' in oname:
            return MAT_TAILLIGHT
        if 'OREANGE_GLASS' in mname or 'OREANGE_GLASS' in oname:
            return MAT_BLINKER
        if 'Window' in mname:
            # Front headlight outer clear covers (low & at front nose) -> let glow cleanly as headlight!
            if avg_z < -1.52 and avg_y < 0.72 and abs(avg_x) > 0.42:
                return MAT_HEADLIGHT
            return MAT_GLASS
        if 'Light' in mname:
            if avg_z < -1.2:
                # Front xenon projector pods
                return MAT_HEADLIGHT if avg_y > 0.42 else MAT_CARBON
            if avg_z > 1.7:
                # Iconic twin circular afterburner LED taillights & dual center titanium exhausts!
                if abs(avg_x) > 0.42 and avg_y > 0.54:
                    return MAT_TAILLIGHT
                if abs(avg_x) < 0.30 and 0.42 < avg_y < 0.62:
                    return MAT_CHROME
                return MAT_CARBON
            return MAT_CARBON
        if 'Carbon' in mname:
            return MAT_CARBON
        if 'Badge' in mname:
            return MAT_CHROME
        if 'ManufacturerPlate' in mname:
            return MAT_PLATE
        if 'Engine' in mname:
            return MAT_CHROME if avg_y > 0.66 else MAT_INTERIOR
        if 'Grille' in mname or 'Interior' in mname or 'SeatBelt' in mname:
            return MAT_INTERIOR
        if 'Base' in mname:
            return MAT_CARBON if avg_y < 0.32 else MAT_RUBBER
        if 'Coloured' in mname:
            # Lower sills / side intakes / rear aero stay crisp carbon or paint
            if avg_y < 0.25:
                return MAT_CARBON
            return MAT_PAINT
        return MAT_PAINT

    verts, norms, tris, vmap = extract_objects_to_kiyi(body_objs, to_kiyi, n_to_kiyi, classify, angle_deg=36.0)

    spec = {
        'length': 4.76,
        'width': 1.10,
        'roof': 1.12,
        'radius': 0.35,
        'track': 1.84,
        'front': -1.39,
        'rear': 1.39,
    }
    for side in (-1.0, 1.0):
        add_static_caliper(verts, norms, tris, vmap, side * spec['track'] * 0.5, spec['radius'] + 0.02, spec['front'], side, spec['radius'], True)
        add_static_caliper(verts, norms, tris, vmap, side * spec['track'] * 0.5, spec['radius'] + 0.02, spec['rear'], side, spec['radius'], False)

    ao = bake_vertex_ao(verts, norms, tris, max_dist=1.1)
    w_verts, w_norms, w_ao, w_tris = build_forza_wheel('ford_gt', spec['radius'], 0.31)
    print(f'  Ford GT final: body={len(verts)}v/{len(tris)}t, wheel={len(w_verts)}v/{len(w_tris)}t')
    return {
        'spec': spec,
        'body': pack_geometry(verts, norms, ao, tris),
        'wheel': pack_geometry(w_verts, w_norms, w_ao, w_tris),
    }


def remaster_audi_etron():
    print('=== Remastering 2018 AUDI E-TRON VISION GT ===')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltf = REPO / 'cars' / '2018__audi_e-tron_vision_gran_turismo' / 'scene.gltf'
    bpy.ops.import_scene.gltf(filepath=str(gltf))

    # Skip wheels (Object_17..21) and duplicate Object_12 (identical to Object_11)
    skip_names = {'Object_12', 'Object_17', 'Object_18', 'Object_19', 'Object_20', 'Object_21'}
    body_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name not in skip_names]

    # Smart exterior-weighted decimation: lush smooth Vision GT body, lean hidden engine/interior
    ratios = {
        'Object_5': 0.23,   # Main sculpted body shell (~8k tris!)
        'Object_6': 0.22,   # Front hood/fender vents
        'Object_8': 0.14,   # Headlight/taillight reflectors
        'Object_9': 0.16,   # Carbon aero / undertray / diffuser
        'Object_15': 0.22,  # Glass canopy & rear/front lenses
        'Object_16': 0.24,  # Side windows & light strips
        'Object_14': 0.18,  # Dull plastic trim
        'Object_7': 0.12,   # Interior
        'Object_11': 0.15,  # Engine / mechanical
    }
    for o in body_objs:
        r = ratios.get(o.name, 0.75)
        safe_decimate(o, r)

    x_center = 0.003
    z_ground = -0.19

    def to_kiyi(co):
        return (-co.y, co.z - z_ground, -(co.x - x_center))

    def n_to_kiyi(ln):
        return (-ln.y, ln.z, -ln.x)

    def classify(oname, mname, kpts, knrms, uvs):
        avg_x = (kpts[0][0] + kpts[1][0] + kpts[2][0]) / 3.0
        avg_y = (kpts[0][1] + kpts[1][1] + kpts[2][1]) / 3.0
        avg_z = (kpts[0][2] + kpts[1][2] + kpts[2][2]) / 3.0
        ax = abs(avg_x)

        # Clean, crisp, ZERO-blotch Audi Sport Vision GT livery!
        if oname == 'Object_5':
            # Rear aero wing blade (carbon) & endplates (crimson accent)
            if avg_z > 2.08 and avg_y > 0.80:
                return MAT_STRIPE if ax > 0.82 else MAT_CARBON
            # Deep rear diffuser & lower aero splitter/side-skirts
            if avg_y < 0.24:
                return MAT_CARBON
            if avg_z > 2.18 and avg_y < 0.54:
                return MAT_CARBON
            # Sleek clean Audi Sport crimson rear deck spine & diffuser highlight (no jagged door seam!)
            if avg_z > 1.85 and avg_y > 0.62 and ax < 0.56:
                return MAT_STRIPE
            # Roof sleek dark carbon fiber spine
            if -0.35 < avg_z < 1.25 and avg_y > 1.04 and ax < 0.48:
                return MAT_CARBON
            # Front Singleframe aggressive honeycomb grille center
            if avg_z < -2.14 and ax < 0.56 and avg_y < 0.56:
                return MAT_CARBON
            return MAT_PAINT
        if oname == 'Object_6':
            return MAT_CARBON if ax > 0.58 else MAT_PAINT
        if oname == 'Object_7':
            return MAT_INTERIOR
        if oname == 'Object_8':
            # Reflectors: razor front LEDs and blazing rear e-tron light bar!
            if avg_z < -1.78 and avg_y > 0.42:
                return MAT_HEADLIGHT
            if avg_z > 2.00 and avg_y > 0.48:
                return MAT_TAILLIGHT
            if ax > 0.88 and avg_y < 0.52 and -1.6 < avg_z < -1.1:
                return MAT_BLINKER
            return MAT_CHROME
        if oname in ('Object_15', 'Object_16'):
            if avg_z < -1.85 and avg_y > 0.44:
                return MAT_HEADLIGHT
            if avg_z > 2.06 and avg_y > 0.52:
                return MAT_TAILLIGHT
            return MAT_GLASS
        if oname in ('Object_9', 'Object_13', 'Object_14'):
            return MAT_CARBON if avg_y > 0.14 else MAT_RUBBER
        if oname in ('Object_2', 'Object_3', 'Object_4', 'Object_10', 'Object_11'):
            return MAT_CHROME
        return MAT_CARBON

    verts, norms, tris, vmap = extract_objects_to_kiyi(body_objs, to_kiyi, n_to_kiyi, classify, angle_deg=35.0)

    spec = {
        'length': 5.05,
        'width': 1.09,
        'roof': 1.18,
        'radius': 0.36,
        'track': 1.84,
        'front': -1.38,
        'rear': 1.37,
    }
    for side in (-1.0, 1.0):
        add_static_caliper(verts, norms, tris, vmap, side * spec['track'] * 0.5, spec['radius'] + 0.02, spec['front'], side, spec['radius'], True)
        add_static_caliper(verts, norms, tris, vmap, side * spec['track'] * 0.5, spec['radius'] + 0.02, spec['rear'], side, spec['radius'], False)

    ao = bake_vertex_ao(verts, norms, tris, max_dist=1.15)
    w_verts, w_norms, w_ao, w_tris = build_forza_wheel('audi_etron', spec['radius'], 0.33)
    print(f'  Audi e-tron final: body={len(verts)}v/{len(tris)}t, wheel={len(w_verts)}v/{len(w_tris)}t')
    return {
        'spec': spec,
        'body': pack_geometry(verts, norms, ao, tris),
        'wheel': pack_geometry(w_verts, w_norms, w_ao, w_tris),
    }


def main():
    out = {
        'version': '2.0-forza-pbr',
        'phoenix': remaster_phoenix(),
        'ford_gt': remaster_ford_gt(),
        'audi_etron': remaster_audi_etron(),
    }
    out_path = REPO / 'scripts' / 'remastered_vehicles.json'
    out_path.write_text(json.dumps(out, separators=(',', ':')), encoding='utf-8')
    sz = os.path.getsize(out_path)
    print(f'SUCCESS: Wrote {out_path} ({sz / 1024:.1f} KB)')
    for k in ('phoenix', 'ford_gt', 'audi_etron'):
        b = out[k]['body']
        w = out[k]['wheel']
        print(f"  {k}: body={b['vcount']}v/{b['tcount']}t bounds={b['bounds']} | wheel={w['vcount']}v/{w['tcount']}t")


if __name__ == '__main__':
    main()
