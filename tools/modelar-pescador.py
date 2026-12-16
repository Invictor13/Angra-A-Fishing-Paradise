"""
Models, textures, rigs, and animates the first-person coastal fisherman
('Pescador Praiano') and handheld 3D props in Blender 5.3.

Uses connected Blender SKIN + Laplacian Smooth + Catmull-Clark SUBSURF
manifolds so shirt+sleeves, shorts, arms+palms+fingers, and legs+feet+toes
are 100% seamless organic meshes with zero detached blocks or joint seams.

Coordinate convention (Blender Z-up -> glTF / Three.js Y-up):
  +Y in Blender  -> -Z in Three.js (character faces +Y forward in Blender)
  +X in Blender  -> +X in Three.js (Right = +X, Left = -X)
  +Z in Blender  -> +Y in Three.js (feet at Z = 0, eyes at Z = 1.65)
"""
from math import cos, sin, pi
from pathlib import Path
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector


ROOT_DIR = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT_DIR / "modelos" / "Personagens" / "pescador-bonfim"
OUT_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Procedural PBR texture builders
# ---------------------------------------------------------------------------

def smooth_noise(res, freq, seed):
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq), dtype=np.float32)
    y, x = np.mgrid[0:res, 0:res].astype(np.float32) / res
    gx, gy = x * freq, y * freq
    ix, iy = gx.astype(np.int32), gy.astype(np.int32)
    fx, fy = gx - ix, gy - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    ix1 = (ix + 1) % freq
    iy1 = (iy + 1) % freq
    return (
        (1.0 - uy) * ((1.0 - ux) * grid[iy, ix] + ux * grid[iy, ix1])
        + uy * ((1.0 - ux) * grid[iy1, ix] + ux * grid[iy1, ix1])
    )


def make_image(name, rgba_float):
    h, w, _ = rgba_float.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.pixels.foreach_set(np.clip(rgba_float, 0.0, 1.0).ravel())
    img.pack()
    return img


def get_bsdf(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def build_skin_material():
    res = 512
    n_macro = smooth_noise(res, 6, 101)
    n_med = smooth_noise(res, 21, 202)
    n_fine = smooth_noise(res, 73, 303)
    var = (n_macro - 0.5) * 0.038 + (n_med - 0.5) * 0.022 + (n_fine - 0.5) * 0.012
    r = 0.88 + var * 0.85
    g = 0.70 + var * 0.72 - np.maximum(0.0, n_macro - 0.55) * 0.035
    b = 0.59 + var * 0.62 - np.maximum(0.0, n_macro - 0.55) * 0.045
    img = make_image("Tex_Pele_Pescador", np.stack([r, g, b, np.ones_like(r)], axis=2).astype(np.float32))

    mat = bpy.data.materials.new("Pescador_Pele")
    bsdf = get_bsdf(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.54
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.40
    return mat


def build_shirt_material():
    res = 512
    y, x = np.mgrid[0:res, 0:res].astype(np.float32)
    weave = (0.5 + 0.5 * np.sin(x * (2.0 * pi / 4.0))) * (0.5 + 0.5 * np.sin(y * (2.0 * pi / 4.0)))
    fold = smooth_noise(res, 10, 404)
    r = 0.085 + fold * 0.025 + weave * 0.012
    g = 0.165 + fold * 0.038 + weave * 0.018
    b = 0.285 + fold * 0.052 + weave * 0.025
    img = make_image("Tex_Camisa_Marinho", np.stack([r, g, b, np.ones_like(r)], axis=2).astype(np.float32))

    mat = bpy.data.materials.new("Pescador_Camisa")
    bsdf = get_bsdf(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.84
    return mat


def build_shorts_material():
    res = 512
    y, x = np.mgrid[0:res, 0:res].astype(np.float32)
    linen = 0.5 + 0.25 * np.sin(x * (2.0 * pi / 3.0)) + 0.25 * np.sin(y * (2.0 * pi / 5.0))
    mott = smooth_noise(res, 12, 505)
    r = 0.66 + mott * 0.055 + (linen - 0.5) * 0.028
    g = 0.58 + mott * 0.048 + (linen - 0.5) * 0.024
    b = 0.45 + mott * 0.038 + (linen - 0.5) * 0.020
    img = make_image("Tex_Bermuda_Praia", np.stack([r, g, b, np.ones_like(r)], axis=2).astype(np.float32))

    mat = bpy.data.materials.new("Pescador_Bermuda")
    bsdf = get_bsdf(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.86
    return mat


def build_simple_pbr(name, rgb, roughness=0.45, metallic=0.0, emission=None):
    mat = bpy.data.materials.new(name)
    bsdf = get_bsdf(mat)
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 2.0
    return mat


def build_compass_dial_material():
    res = 512
    yy, xx = np.mgrid[0:res, 0:res].astype(np.float32)
    cx = (xx - 256.0) / 256.0
    cy = (yy - 256.0) / 256.0
    rad = np.hypot(cx, cy)
    ang = np.arctan2(cy, cx)
    r = np.full((res, res), 0.94, dtype=np.float32)
    g = np.full((res, res), 0.90, dtype=np.float32)
    b = np.full((res, res), 0.81, dtype=np.float32)

    ring1 = (np.abs(rad - 0.88) < 0.016) | (np.abs(rad - 0.72) < 0.008)
    ticks36 = (rad > 0.74) & (rad < 0.87) & (np.abs(np.sin(ang * 18.0)) < 0.08)
    cardinal = (rad > 0.58) & (rad < 0.87) & (np.abs(np.sin(ang * 2.0)) < 0.035)
    north_mark = (cy > 0.46) & (cy < 0.84) & (np.abs(cx) < 0.055 * (0.88 - cy) * 3.2)

    ink = ring1 | ticks36 | cardinal
    r[ink], g[ink], b[ink] = 0.14, 0.23, 0.26
    r[north_mark], g[north_mark], b[north_mark] = 0.76, 0.18, 0.14

    img = make_image("Tex_Mostrador_Bussola", np.stack([r, g, b, np.ones_like(r)], axis=2))
    mat = bpy.data.materials.new("Bussola_Mostrador")
    bsdf = get_bsdf(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.35
    return mat


# ---------------------------------------------------------------------------
# Connected SKIN + SMOOTH + SUBSURF organic manifold builder
# ---------------------------------------------------------------------------

def add_box_uv(obj, scale=2.2):
    mesh = obj.data
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                u, w = v.x * scale, v.y * scale
            elif ay >= ax:
                u, w = v.x * scale, v.z * scale
            else:
                u, w = v.y * scale, v.z * scale
            uv_layer.data[li].uv = (u + 0.5, w + 0.5)


def build_skin_manifold(name, nodes, edges, roots, materials, smooth_iter=4, smooth_fac=0.45, subsurf=2):
    """
    Builds a single continuous manifold mesh from a branching graph of
    (co, rx, ry) nodes using Blender's SKIN modifier + Smooth + Catmull-Clark SUBSURF.
    """
    mesh = bpy.data.meshes.new(name)
    verts = [n[0] for n in nodes]
    mesh.from_pydata(verts, edges, [])
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in materials:
        mesh.materials.append(m)

    skin_mod = obj.modifiers.new("Skin", "SKIN")
    skin_mod.branch_smoothing = 0.65
    skin_mod.use_smooth_shade = True
    skin_data = obj.data.skin_vertices[0].data
    for idx, (_, rx, ry) in enumerate(nodes):
        skin_data[idx].radius = (rx, ry)
        skin_data[idx].use_root = (idx in roots)

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=skin_mod.name)

    if smooth_iter > 0:
        sm = obj.modifiers.new("Smooth", "SMOOTH")
        sm.factor = smooth_fac
        sm.iterations = smooth_iter
        bpy.ops.object.modifier_apply(modifier=sm.name)

    if subsurf > 0:
        sub = obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = subsurf
        sub.render_levels = subsurf
        bpy.ops.object.modifier_apply(modifier=sub.name)

    # Clean normals & smooth shading
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0004)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(obj.data)
    bm.free()
    obj.select_set(False)
    add_box_uv(obj)
    return obj


# ---------------------------------------------------------------------------
# 1) Seamless Tailored Navy T-Shirt (Torso + Sewn Short Sleeves in ONE Manifold)
# ---------------------------------------------------------------------------

def build_seamless_shirt(shirt_mat):
    # Athletic coastal T-shirt overlapping shorts waist cleanly from z=0.81 to z=1.44
    nodes = [
        ((0.0, -0.010, 0.815), 0.174, 0.120),  # 0: Lower hem overlapping shorts waist (zero gap!)
        ((0.0, -0.008, 0.940), 0.168, 0.116),  # 1: Waist
        ((0.0, -0.004, 1.100), 0.182, 0.124),  # 2: Ribcage
        ((0.0,  0.002, 1.260), 0.198, 0.132),  # 3: Pectorals / chest
        ((0.0, -0.005, 1.385), 0.198, 0.122),  # 4: Shoulder hub
        ((0.0, -0.008, 1.445), 0.095, 0.078),  # 5: Headless collar rim
        # Right sewn short sleeve (+X)
        (( 0.195, -0.006, 1.385), 0.076, 0.080),
        (( 0.280, -0.006, 1.385), 0.068, 0.070),
        (( 0.350, -0.006, 1.385), 0.064, 0.065),
        # Left sewn short sleeve (-X)
        ((-0.195, -0.006, 1.385), 0.076, 0.080),
        ((-0.280, -0.006, 1.385), 0.068, 0.070),
        ((-0.350, -0.006, 1.385), 0.064, 0.065),
    ]
    edges = [
        (0, 1), (1, 2), (2, 3), (3, 4), (4, 5),
        (4, 6), (6, 7), (7, 8),
        (4, 9), (9, 10), (10, 11),
    ]
    return build_skin_manifold("Pescador_Camisa_Mesh", nodes, edges, {0}, [shirt_mat], smooth_iter=1, smooth_fac=0.20, subsurf=2)


# ---------------------------------------------------------------------------
# 2) Seamless Tailored Khaki Beach Shorts (Waist + Crotch + Both Legs in ONE Manifold!)
# ---------------------------------------------------------------------------

def build_seamless_shorts(shorts_mat):
    nodes = [
        ((0.0, -0.010, 0.900), 0.166, 0.114),   # 0: Waistband inside shirt hem
        ((0.0, -0.010, 0.815), 0.172, 0.118),   # 1: Pelvis / hip hub
        # Right shorts leg (+X)
        (( 0.100, -0.008, 0.745), 0.098, 0.102),
        (( 0.100, -0.006, 0.615), 0.094, 0.096),
        (( 0.100, -0.004, 0.495), 0.090, 0.092),
        # Left shorts leg (-X)
        ((-0.100, -0.008, 0.745), 0.098, 0.102),
        ((-0.100, -0.006, 0.615), 0.094, 0.096),
        ((-0.100, -0.004, 0.495), 0.090, 0.092),
    ]
    edges = [
        (0, 1),
        (1, 2), (2, 3), (3, 4),
        (1, 5), (5, 6), (6, 7),
    ]
    return build_skin_manifold("Pescador_Bermuda_Mesh", nodes, edges, {0}, [shorts_mat], smooth_iter=1, smooth_fac=0.20, subsurf=2)


# ---------------------------------------------------------------------------
# 3) Seamless Connected Arms + Fleshy Webbed Palms + 5 Fingers & Legs + 5-Toe Bare Feet!
# ---------------------------------------------------------------------------

def build_all_quad_arm_and_hand(bm, s):
    """
    Pure all-quad character artist topology (ZERO Skin-modifier artifacts!):
    10-vertex cross-section loop extruded from bicep -> elbow -> forearm -> wrist ->
    broad 4-column palm -> 4 individually extruded quad fingers + 1 side-extruded
    opposable thumb, smoothed via Catmull-Clark Subdivision Surface (level 2).
    """
    sh_y = -0.006
    sh_z = 1.385

    # Normalized 10-vertex ring template in (u_y, v_z):
    # Top (dorsal +Z): indices 0..4 from +Y (thumb/index side) to -Y (pinky side)
    # Bottom (palmar -Z): indices 5..9 from -Y (pinky side) back to +Y (thumb/index side)
    # This naturally forms 4 top-bottom quad columns at the distal cap:
    #   Col 0 (Index):  (0, 1, 8, 9)
    #   Col 1 (Middle): (1, 2, 7, 8)
    #   Col 2 (Ring):   (2, 3, 6, 7)
    #   Col 3 (Pinky):  (3, 4, 5, 6)
    # And thumb side wall is edge (9, 0)!
    u_cols = [0.96, 0.48, 0.0, -0.48, -0.96]

    def make_ring(x_abs, yc, zc, half_y, half_z, roundness=1.0):
        verts = []
        for idx_u, u in enumerate(u_cols):
            # Blend between circular arm cross-section and flatter rectangular palm cross-section
            circ_z = (max(0.08, 1.0 - u * u * 0.78)) ** 0.5
            z_top = zc + half_z * ((1.0 - roundness) * 0.88 + roundness * circ_z)
            y_val = yc + u * half_y
            verts.append(bm.verts.new((s * x_abs, y_val, z_top)))
        for idx_u, u in enumerate(reversed(u_cols)):
            circ_z = (max(0.08, 1.0 - u * u * 0.78)) ** 0.5
            z_bot = zc - half_z * ((1.0 - roundness) * 0.82 + roundness * circ_z)
            y_val = yc + u * half_y
            verts.append(bm.verts.new((s * x_abs, y_val, z_bot)))
        return verts

    sections = [
        # (x_abs, yc, zc, half_y, half_z, roundness)
        (0.250, sh_y,         sh_z,         0.048, 0.050, 1.00), # 0: Upper bicep
        (0.370, sh_y - 0.002, sh_z,         0.045, 0.046, 1.00), # 1: Lower bicep
        (0.475, sh_y - 0.005, sh_z,         0.042, 0.041, 0.95), # 2: Elbow
        (0.560, sh_y + 0.001, sh_z,         0.044, 0.039, 0.92), # 3: Upper forearm
        (0.668, sh_y + 0.002, sh_z,         0.036, 0.029, 0.80), # 4: Lower forearm
        (0.746, sh_y + 0.002, sh_z,         0.031, 0.020, 0.55), # 5: Wrist
        (0.774, sh_y + 0.004, sh_z - 0.001, 0.039, 0.017, 0.30), # 6: Palm base (thumb side!)
        (0.806, sh_y + 0.002, sh_z - 0.002, 0.043, 0.015, 0.18), # 7: Mid palm (thumb web!)
        (0.836, sh_y + 0.000, sh_z - 0.002, 0.042, 0.013, 0.12), # 8: Knuckle line
    ]

    rings = [make_ring(*sec) for sec in sections]

    def add_quad(v0, v1, v2, v3):
        f = bm.faces.new((v0, v1, v2, v3) if s > 0 else (v3, v2, v1, v0))
        f.smooth = True
        return f

    thumb_quad_face = None
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(10):
            jn = (j + 1) % 10
            if i == 6 and j == 9:
                # Leave open socket for seamless manifold thumb extrusion (zero internal faces!)
                thumb_quad_face = (r0[9], r0[0], r1[0], r1[9])
                continue
            add_quad(r0[j], r0[jn], r1[jn], r1[j])

    # Cap bicep root inside sleeve with 4 clean quads
    r_start = rings[0]
    for col in range(4):
        add_quad(r_start[9 - col], r_start[8 - col], r_start[col + 1], r_start[col])

    # Extrude 4 clean quad fingers from the 4 distal palm columns at rings[-1]!
    rk = rings[-1]
    finger_cols = [
        # (v_tl, v_tr, v_br, v_bl, flen, splay_y)
        (rk[0], rk[1], rk[8], rk[9], 0.068,  0.004), # Index
        (rk[1], rk[2], rk[7], rk[8], 0.076,  0.001), # Middle
        (rk[2], rk[3], rk[6], rk[7], 0.070, -0.002), # Ring
        (rk[3], rk[4], rk[5], rk[6], 0.056, -0.005), # Pinky
    ]
    for v0, v1, v2, v3, flen, splay in finger_cols:
        prev_loop = [v0, v1, v2, v3]
        yc = sum(v.co.y for v in prev_loop) * 0.25
        zc = sum(v.co.z for v in prev_loop) * 0.25
        hy0 = abs(v0.co.y - v1.co.y) * 0.42  # Slight 16% inset creates natural inter-finger gap!
        hz0 = abs(v0.co.z - v3.co.z) * 0.48
        for t, taper in [(0.05, 0.96), (0.38, 0.90), (0.72, 0.82), (1.00, 0.62)]:
            fx = 0.836 + t * flen
            fy = yc + t * splay
            fz = zc - (t * t) * 0.003
            hy = hy0 * taper
            hz = hz0 * taper
            cur_loop = [
                bm.verts.new((s * fx, fy + hy, fz + hz)),
                bm.verts.new((s * fx, fy - hy, fz + hz)),
                bm.verts.new((s * fx, fy - hy, fz - hz)),
                bm.verts.new((s * fx, fy + hy, fz - hz)),
            ]
            for j in range(4):
                jn = (j + 1) % 4
                add_quad(prev_loop[j], prev_loop[jn], cur_loop[jn], cur_loop[j])
            prev_loop = cur_loop
        add_quad(prev_loop[0], prev_loop[1], prev_loop[2], prev_loop[3])

    # Extrude Opposable Thumb seamlessly from thumb_quad_face on the radial palm edge!
    # thumb_quad_face = (r6_bot, r6_top, r7_top, r7_bot)
    tb0, tt0, tt1, tb1 = thumb_quad_face
    prev_t = [tt0, tt1, tb1, tb0]
    t_steps = [
        # (x_abs, y_off, z_off, r_width, r_thick)
        (0.798, 0.044, -0.008, 0.0135, 0.0125),
        (0.818, 0.062, -0.012, 0.0115, 0.0108),
        (0.836, 0.076, -0.015, 0.0102, 0.0095),
        (0.851, 0.086, -0.017, 0.0074, 0.0068),
    ]
    t_axis = Vector((s * 0.72, 0.68, -0.14)).normalized()
    t_up = Vector((0.0, 0.0, 1.0))
    t_perp = t_axis.cross(t_up).normalized()
    t_up = t_perp.cross(t_axis).normalized()
    for tx_a, tyo, tzo, rw, rh in t_steps:
        c = Vector((s * tx_a, sh_y + tyo, sh_z + tzo))
        # Match winding of [tt0 (back-top), tt1 (front-top), tb1 (front-bot), tb0 (back-bot)]
        p_bt = c - t_perp * (s * rw) + t_up * rh
        p_ft = c + t_perp * (s * rw) + t_up * rh
        p_fb = c + t_perp * (s * rw) - t_up * rh
        p_bb = c - t_perp * (s * rw) - t_up * rh
        cur_t = [bm.verts.new(p_bt), bm.verts.new(p_ft), bm.verts.new(p_fb), bm.verts.new(p_bb)]
        for j in range(4):
            jn = (j + 1) % 4
            add_quad(prev_t[j], prev_t[jn], cur_t[jn], cur_t[j])
        prev_t = cur_t
    add_quad(prev_t[0], prev_t[1], prev_t[2], prev_t[3])


def build_all_quad_leg_and_foot(bm, s):
    """
    Pure all-quad lower leg + ankle + heel + arched foot + 5 individually extruded toes!
    """
    cx = s * 0.100
    u_cols = [-0.96, -0.56, -0.18, 0.20, 0.58, 0.96] # 6 columns -> 5 quad toe columns (12-vert ring)!

    def add_quad_rh(v0, v1, v2, v3):
        f = bm.faces.new((v0, v1, v2, v3))
        f.smooth = True
        return f

    # Leg rings from upper thigh (z=0.74) down to ankle (z=0.085) -> heel -> forefoot ball!
    def leg_ring(yc, zc, rx, ry):
        pts = []
        for i in range(12):
            a = (i / 12.0) * 2.0 * pi
            pts.append(bm.verts.new((cx + rx * cos(a), yc + ry * sin(a), zc)))
        return pts

    leg_secs = [
        (-0.006, 0.740, 0.078, 0.082),
        (-0.002, 0.585, 0.070, 0.073),
        ( 0.005, 0.475, 0.060, 0.063),
        (-0.014, 0.345, 0.062, 0.068),
        (-0.010, 0.205, 0.047, 0.051),
        (-0.008, 0.090, 0.040, 0.045),
        (-0.016, 0.036, 0.038, 0.050),
    ]
    l_rings = [leg_ring(*sec) for sec in leg_secs]
    for i in range(len(l_rings) - 1):
        r0, r1 = l_rings[i], l_rings[i + 1]
        for j in range(12):
            jn = (j + 1) % 12
            add_quad_rh(r0[j], r1[j], r1[jn], r0[jn])
    bm.faces.new(l_rings[0]).smooth = True
    bm.faces.new(list(reversed(l_rings[-1]))).smooth = True

    # Seamless arched foot lofted forward (+Y) from heel (-0.048) to ball (0.116) with 12-vert 5-column ring
    def foot_ring(x_shift, yc, zc, half_x, half_z, roundness):
        verts = []
        for u in u_cols:
            cz = (max(0.1, 1.0 - u * u * 0.72)) ** 0.5
            zt = zc + half_z * ((1.0 - roundness) * 0.9 + roundness * cz)
            verts.append(bm.verts.new((cx + s * x_shift + s * u * half_x, yc, zt)))
        for u in reversed(u_cols):
            zb = max(0.003, zc - half_z * 0.78)
            verts.append(bm.verts.new((cx + s * x_shift + s * u * half_x, yc, zb)))
        return verts

    f_secs = [
        ( 0.000, -0.048, 0.028, 0.034, 0.024, 0.8),
        ( 0.000,  0.002, 0.036, 0.038, 0.030, 0.7),
        (-0.002,  0.056, 0.029, 0.043, 0.023, 0.4),
        (-0.004,  0.114, 0.018, 0.046, 0.014, 0.15),
    ]
    f_rings = [foot_ring(*sec) for sec in f_secs]

    def add_fquad(v0, v1, v2, v3):
        f = bm.faces.new((v0, v1, v2, v3) if s < 0 else (v3, v2, v1, v0))
        f.smooth = True

    for i in range(len(f_rings) - 1):
        r0, r1 = f_rings[i], f_rings[i + 1]
        for j in range(12):
            jn = (j + 1) % 12
            add_fquad(r0[j], r0[jn], r1[jn], r1[j])
    for col in range(5):
        r0 = f_rings[0]
        add_fquad(r0[11 - col], r0[10 - col], r0[col + 1], r0[col])

    # Extrude 5 compact anatomical toes from f_rings[-1] (Col 0 = medial Big Toe -> Col 4 = Little Toe)
    rb = f_rings[-1]
    toe_lens = [0.034, 0.029, 0.026, 0.022, 0.018]
    for col, tlen in enumerate(toe_lens):
        prev_loop = [rb[col], rb[col + 1], rb[10 - col], rb[11 - col]]
        xc = sum(v.co.x for v in prev_loop) * 0.25
        zc = sum(v.co.z for v in prev_loop) * 0.25
        hx0 = abs(prev_loop[0].co.x - prev_loop[1].co.x) * (0.50 if col == 0 else 0.43)
        hz0 = abs(prev_loop[0].co.z - prev_loop[3].co.z) * 0.50
        for t, tap in [(0.45, 0.92), (1.0, 0.68)]:
            ty = 0.114 + t * tlen
            tz = max(0.008, zc - t * 0.003)
            hx = hx0 * tap
            hz = hz0 * tap
            cur_loop = [
                bm.verts.new((xc - s * hx, ty, tz + hz)),
                bm.verts.new((xc + s * hx, ty, tz + hz)),
                bm.verts.new((xc + s * hx, ty, max(0.002, tz - hz))),
                bm.verts.new((xc - s * hx, ty, max(0.002, tz - hz))),
            ]
            for j in range(4):
                jn = (j + 1) % 4
                add_fquad(prev_loop[j], prev_loop[jn], cur_loop[jn], cur_loop[j])
            prev_loop = cur_loop
        add_fquad(prev_loop[0], prev_loop[1], prev_loop[2], prev_loop[3])


def build_seamless_skin_limbs(skin_mat):
    bm = bmesh.new()
    for s in (1.0, -1.0):
        build_all_quad_arm_and_hand(bm, s)
        build_all_quad_leg_and_foot(bm, s)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for f in bm.faces:
        f.smooth = True
    mesh = bpy.data.meshes.new("Pescador_Pele_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(skin_mat)
    obj = bpy.data.objects.new("Pescador_Pele_Mesh", mesh)
    bpy.context.collection.objects.link(obj)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=sub.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.select_set(False)
    add_box_uv(obj)
    return obj


def build_diving_fins(fin_mat, accent_mat):
    bm = bmesh.new()
    for side in (-1.0, 1.0):
        cx = side * 0.096
        sections = [
            (-0.062, 0.036, 0.043, 0.032),
            ( 0.040, 0.036, 0.049, 0.034),
            ( 0.145, 0.022, 0.056, 0.018),
            ( 0.260, 0.014, 0.078, 0.008),
            ( 0.410, 0.010, 0.092, 0.006),
            ( 0.485, 0.012, 0.082, 0.005),
        ]
        ring_verts = []
        for yy, zc, rx, rz in sections:
            pts = []
            for i in range(12):
                a = (i / 12.0) * 2.0 * pi
                ca, sa = cos(a), sin(a)
                rib = 1.35 if (yy > 0.16 and abs(ca) > 0.82) else 1.0
                pts.append(bm.verts.new((cx + rx * ca, yy, max(0.002, zc + rz * sa * rib))))
            ring_verts.append(list(reversed(pts)))
        for i in range(len(ring_verts) - 1):
            r0, r1 = ring_verts[i], ring_verts[i + 1]
            for j in range(12):
                jn = (j + 1) % 12
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                cy = sum(v.co.y for v in f.verts) * 0.25
                cxf = abs(sum(v.co.x for v in f.verts) * 0.25 - cx)
                f.material_index = 1 if (0.17 < cy < 0.45 and cxf < 0.062) else 0
                f.smooth = True
        bm.faces.new(list(reversed(ring_verts[0]))).smooth = True
        bm.faces.new(ring_verts[-1]).smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    m = bpy.data.meshes.new("Pescador_Nadadeiras_Mesh")
    bm.to_mesh(m)
    bm.free()
    m.materials.append(fin_mat)
    m.materials.append(accent_mat)
    obj = bpy.data.objects.new("Pescador_Nadadeiras_Mesh", m)
    bpy.context.collection.objects.link(obj)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=sub.name)
    obj.select_set(False)
    add_box_uv(obj)
    return obj


# ---------------------------------------------------------------------------
# Blender-Modeled 3D Handheld Props (Compass & Camera)
# ---------------------------------------------------------------------------

def build_handheld_props():
    brass = build_simple_pbr("Prop_Latao", (0.78, 0.61, 0.31), roughness=0.28, metallic=0.88)
    dark_body = build_simple_pbr("Prop_Corpo_Camera", (0.11, 0.14, 0.17), roughness=0.52, metallic=0.22)
    chrome = build_simple_pbr("Prop_Metal", (0.68, 0.73, 0.76), roughness=0.24, metallic=0.85)
    lens_glass = build_simple_pbr("Prop_Lente", (0.05, 0.20, 0.28), roughness=0.08, metallic=0.90)
    red_mat = build_simple_pbr("Prop_Vermelho", (0.86, 0.16, 0.14), roughness=0.32, emission=(0.95, 0.15, 0.12))
    silver_mat = build_simple_pbr("Prop_Prata", (0.85, 0.89, 0.91), roughness=0.30, metallic=0.7)
    dial_mat = build_compass_dial_material()

    compass_root = bpy.data.objects.new("Bussola_Mao", None)
    bpy.context.collection.objects.link(compass_root)

    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.043, depth=0.015, location=(0, 0, 0))
    c_case = bpy.context.active_object
    c_case.name = "Bussola_Caixa"
    bev = c_case.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.0025
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)
    for p in c_case.data.polygons:
        p.use_smooth = True
    c_case.data.materials.append(brass)
    c_case.parent = compass_root

    bpy.ops.mesh.primitive_torus_add(major_radius=0.042, minor_radius=0.0032, major_segments=32, minor_segments=12, location=(0, 0, 0.0075))
    c_bezel = bpy.context.active_object
    c_bezel.name = "Bussola_Aro"
    for p in c_bezel.data.polygons:
        p.use_smooth = True
    c_bezel.data.materials.append(brass)
    c_bezel.parent = compass_root

    bpy.ops.mesh.primitive_torus_add(major_radius=0.010, minor_radius=0.0022, major_segments=20, minor_segments=8, location=(0, 0.050, 0.002))
    c_loop = bpy.context.active_object
    c_loop.name = "Bussola_Argola"
    for p in c_loop.data.polygons:
        p.use_smooth = True
    c_loop.data.materials.append(brass)
    c_loop.parent = compass_root

    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.039, depth=0.002, location=(0, 0, 0.0076))
    c_dial = bpy.context.active_object
    c_dial.name = "Bussola_Mostrador_Mesh"
    uv = c_dial.data.uv_layers.active or c_dial.data.uv_layers.new(name="UVMap")
    for poly in c_dial.data.polygons:
        for li in poly.loop_indices:
            v = c_dial.data.vertices[c_dial.data.loops[li].vertex_index].co
            uv.data[li].uv = (0.5 + v.x / 0.078, 0.5 + v.y / 0.078)
    c_dial.data.materials.append(dial_mat)
    c_dial.parent = compass_root

    needle_root = bpy.data.objects.new("Agulha_Bussola", None)
    needle_root.location = (0, 0, 0.010)
    bpy.context.collection.objects.link(needle_root)
    needle_root.parent = compass_root

    for half_name, dir_y, mat in [("Agulha_Norte", 1.0, red_mat), ("Agulha_Sul", -1.0, silver_mat)]:
        nbm = bmesh.new()
        v_bl = nbm.verts.new((-0.0038, 0.0, 0.0))
        v_br = nbm.verts.new(( 0.0038, 0.0, 0.0))
        v_top = nbm.verts.new((0.0, 0.0, 0.0022))
        v_tip = nbm.verts.new((0.0, dir_y * 0.032, 0.0005))
        nbm.faces.new((v_bl, v_top, v_tip))
        nbm.faces.new((v_top, v_br, v_tip))
        nbm.faces.new((v_br, v_bl, v_tip))
        bmesh.ops.recalc_face_normals(nbm, faces=list(nbm.faces))
        nm = bpy.data.meshes.new(half_name)
        nbm.to_mesh(nm)
        nbm.free()
        nm.materials.append(mat)
        no = bpy.data.objects.new(half_name, nm)
        bpy.context.collection.objects.link(no)
        no.parent = needle_root

    cam_root = bpy.data.objects.new("Camera_Mao", None)
    bpy.context.collection.objects.link(cam_root)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    chassis = bpy.context.active_object
    chassis.name = "Camera_Chassi"
    chassis.scale = (0.070, 0.026, 0.043)
    bpy.ops.object.transform_apply(scale=True)
    c_bev = chassis.modifiers.new("Bevel", "BEVEL")
    c_bev.width = 0.006
    c_bev.segments = 4
    bpy.ops.object.modifier_apply(modifier=c_bev.name)
    for p in chassis.data.polygons:
        p.use_smooth = True
    chassis.data.materials.append(dark_body)
    chassis.parent = cam_root

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.029, depth=0.036, location=(0.004, 0.034, -0.003), rotation=(pi * 0.5, 0, 0))
    barrel = bpy.context.active_object
    barrel.name = "Camera_Objetiva"
    b_bev = barrel.modifiers.new("Bevel", "BEVEL")
    b_bev.width = 0.002
    b_bev.segments = 2
    bpy.ops.object.modifier_apply(modifier=b_bev.name)
    for p in barrel.data.polygons:
        p.use_smooth = True
    barrel.data.materials.append(chrome)
    barrel.parent = cam_root

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.023, depth=0.004, location=(0.004, 0.052, -0.003), rotation=(pi * 0.5, 0, 0))
    glass = bpy.context.active_object
    glass.name = "Camera_Vidro"
    glass.data.materials.append(lens_glass)
    glass.parent = cam_root

    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.008, depth=0.010, location=(0.044, -0.004, 0.046))
    shutter = bpy.context.active_object
    shutter.name = "Camera_Disparador"
    shutter.data.materials.append(chrome)
    shutter.parent = cam_root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.0042, location=(-0.048, -0.025, 0.028))
    led = bpy.context.active_object
    led.name = "Camera_LED"
    led.data.materials.append(red_mat)
    led.parent = cam_root

    compass_root.location = (0, 0, -5.0)
    cam_root.location = (0, 0, -5.0)
    return compass_root, cam_root


# ---------------------------------------------------------------------------
# Armature Construction + Bone-Heat Skinning
# ---------------------------------------------------------------------------

def build_armature_and_skin(meshes_to_skin):
    arm_data = bpy.data.armatures.new("Esqueleto_Pescador")
    rig = bpy.data.objects.new("Armature_Pescador", arm_data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent_name=None, connect=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent_name:
            b.parent = eb[parent_name]
            b.use_connect = connect
        return b

    add_bone("Pelvis", (0.0, -0.010, 0.84), (0.0, -0.008, 0.99))
    add_bone("Spine",  (0.0, -0.008, 0.99), (0.0, -0.003, 1.18), "Pelvis", connect=True)
    add_bone("Chest",  (0.0, -0.003, 1.18), (0.0, -0.005, 1.42), "Spine", connect=True)

    for side_tag, s in [("R", 1.0), ("L", -1.0)]:
        sh_y = -0.006
        sh_z = 1.385
        add_bone(f"Clavicle_{side_tag}", (s * 0.055, sh_y, 1.375), (s * 0.180, sh_y, sh_z), "Chest", connect=False)
        add_bone(f"UpperArm_{side_tag}", (s * 0.180, sh_y, sh_z), (s * 0.475, sh_y - 0.005, sh_z), f"Clavicle_{side_tag}", connect=True)
        add_bone(f"Forearm_{side_tag}",  (s * 0.475, sh_y - 0.005, sh_z), (s * 0.748, sh_y + 0.002, sh_z), f"UpperArm_{side_tag}", connect=True)
        add_bone(f"Hand_{side_tag}",     (s * 0.748, sh_y + 0.002, sh_z), (s * 0.836, sh_y, sh_z - 0.002), f"Forearm_{side_tag}", connect=True)

        finger_defs = [
            ("Index",   0.028, 0.075,  0.004),
            ("Middle",  0.009, 0.083,  0.001),
            ("Ring",   -0.009, 0.077, -0.002),
            ("Pinky",  -0.027, 0.062, -0.005),
        ]
        for fname, y_off, flen, splay in finger_defs:
            x0 = 0.836
            x1 = x0 + flen * 0.38
            x2 = x0 + flen * 0.72
            x3 = x0 + flen * 1.00
            z0 = sh_z - 0.002
            add_bone(f"{fname}1_{side_tag}", (s * x0, sh_y + y_off, z0), (s * x1, sh_y + y_off + splay * 0.4, z0 - 0.001), f"Hand_{side_tag}", connect=False)
            add_bone(f"{fname}2_{side_tag}", (s * x1, sh_y + y_off + splay * 0.4, z0 - 0.001), (s * x2, sh_y + y_off + splay * 0.75, z0 - 0.003), f"{fname}1_{side_tag}", connect=True)
            add_bone(f"{fname}3_{side_tag}", (s * x2, sh_y + y_off + splay * 0.75, z0 - 0.003), (s * x3, sh_y + y_off + splay, z0 - 0.005), f"{fname}2_{side_tag}", connect=True)

        add_bone(f"Thumb1_{side_tag}", (s * 0.778, sh_y + 0.022, sh_z - 0.005), (s * 0.812, sh_y + 0.056, sh_z - 0.013), f"Hand_{side_tag}", connect=False)
        add_bone(f"Thumb2_{side_tag}", (s * 0.812, sh_y + 0.056, sh_z - 0.013), (s * 0.834, sh_y + 0.074, sh_z - 0.016), f"Thumb1_{side_tag}", connect=True)
        add_bone(f"Thumb3_{side_tag}", (s * 0.834, sh_y + 0.074, sh_z - 0.016), (s * 0.854, sh_y + 0.088, sh_z - 0.018), f"Thumb2_{side_tag}", connect=True)

        # Align all arm/hand bone rolls cleanly so +Z of every arm/hand bone points UP (+Z world) in T-pose!
        for bname in [f"UpperArm_{side_tag}", f"Forearm_{side_tag}", f"Hand_{side_tag}"]:
            eb[bname].align_roll(Vector((0, 0, 1)))

    for side_tag, s in [("R", 1.0), ("L", -1.0)]:
        cx = s * 0.096
        add_bone(f"Thigh_{side_tag}", (cx, -0.008, 0.840), (cx,  0.004, 0.475), "Pelvis", connect=False)
        add_bone(f"Shin_{side_tag}",  (cx,  0.004, 0.475), (cx, -0.008, 0.088), f"Thigh_{side_tag}", connect=True)
        add_bone(f"Foot_{side_tag}",  (cx, -0.008, 0.088), (cx - s * 0.004, 0.115, 0.019), f"Shin_{side_tag}", connect=True)
        add_bone(f"Toe_{side_tag}",   (cx - s * 0.004, 0.115, 0.019), (cx - s * 0.004, 0.175, 0.011), f"Foot_{side_tag}", connect=True)
        for bname in [f"Thigh_{side_tag}", f"Shin_{side_tag}"]:
            eb[bname].align_roll(Vector((0, 1, 0))) # +Z of leg bones points FORWARD (+Y)!
        eb[f"Foot_{side_tag}"].align_roll(Vector((0, 0, 1)))

    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes_to_skin:
        m.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    for m in meshes_to_skin:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    return rig


# ---------------------------------------------------------------------------
# Animation Actions (world-space bone aiming = zero twist / zero backward knees!)
# ---------------------------------------------------------------------------

def world_rot_to_pose_quat(pbone, target_dir_world, z_hint_world):
    """
    Computes pose bone rotation_quaternion so bone's +Y axis points along
    target_dir_world and bone's +Z axis aligns with z_hint_world!
    """
    y_ax = Vector(target_dir_world).normalized()
    zh = Vector(z_hint_world)
    x_ax = y_ax.cross(zh)
    if x_ax.length_squared < 1e-6:
        x_ax = y_ax.cross(Vector((1, 0, 0)))
    x_ax.normalize()
    z_ax = x_ax.cross(y_ax).normalized()
    world_mat = Matrix((
        (x_ax.x, y_ax.x, z_ax.x, 0),
        (x_ax.y, y_ax.y, z_ax.y, 0),
        (x_ax.z, y_ax.z, z_ax.z, 0),
        (0, 0, 0, 1),
    ))
    if pbone.parent:
        rest_local = pbone.parent.bone.matrix_local.inverted() @ pbone.bone.matrix_local
        desired_local = (pbone.parent.matrix @ rest_local).inverted() @ world_mat
    else:
        desired_local = pbone.bone.matrix_local.inverted() @ world_mat
    return desired_local.to_quaternion()


def reset_pose(rig):
    for pb in rig.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    bpy.context.view_layer.update()


def pose_arm_twist_free(rig, side_tag, upper_dir, elbow_out_z, fore_dir, hand_dir, dorsum_up_z):
    """
    Poses UpperArm -> Forearm -> Hand distributing pronation/supination smoothly
    across the forearm so the wrist NEVER twists into a candy-wrapper pinch!
    Note: because align_roll((0,0,1)) made +Z = DORSUM (back of hand) in T-pose,
    dorsum_up_z is the direction the BACK OF THE HAND faces!
    """
    pb_u = rig.pose.bones[f"UpperArm_{side_tag}"]
    pb_u.rotation_quaternion = world_rot_to_pose_quat(pb_u, upper_dir, elbow_out_z)
    bpy.context.view_layer.update()

    # Forearm carries 65% of the hand's dorsum roll so wrist twist stays < 25 deg!
    fore_z = (Vector(elbow_out_z).normalized() * 0.35 + Vector(dorsum_up_z).normalized() * 0.65).normalized()
    pb_f = rig.pose.bones[f"Forearm_{side_tag}"]
    pb_f.rotation_quaternion = world_rot_to_pose_quat(pb_f, fore_dir, fore_z)
    bpy.context.view_layer.update()

    pb_h = rig.pose.bones[f"Hand_{side_tag}"]
    pb_h.rotation_quaternion = world_rot_to_pose_quat(pb_h, hand_dir, dorsum_up_z)
    bpy.context.view_layer.update()


def pose_leg_world(rig, side_tag, hip_flex, knee_flex, ankle_pitch=0.0):
    """
    hip_flex > 0 swings thigh FORWARD (+Y);
    knee_flex > 0 bends shin BACKWARD/DOWN relative to thigh (anatomical knee!).
    """
    thigh_dir = Vector((0.0, sin(hip_flex), -cos(hip_flex)))
    thigh_fwd = Vector((0.0, cos(hip_flex),  sin(hip_flex)))
    pb_t = rig.pose.bones[f"Thigh_{side_tag}"]
    pb_t.rotation_quaternion = world_rot_to_pose_quat(pb_t, thigh_dir, thigh_fwd)
    bpy.context.view_layer.update()

    shin_ang = hip_flex - knee_flex
    shin_dir = Vector((0.0, sin(shin_ang), -cos(shin_ang)))
    shin_fwd = Vector((0.0, cos(shin_ang),  sin(shin_ang)))
    pb_s = rig.pose.bones[f"Shin_{side_tag}"]
    pb_s.rotation_quaternion = world_rot_to_pose_quat(pb_s, shin_dir, shin_fwd)
    bpy.context.view_layer.update()

    foot_ang = shin_ang + ankle_pitch
    foot_dir = Vector((0.0, cos(foot_ang), sin(foot_ang) - 0.14))
    foot_up  = Vector((0.0, -sin(foot_ang), cos(foot_ang)))
    pb_ft = rig.pose.bones[f"Foot_{side_tag}"]
    pb_ft.rotation_quaternion = world_rot_to_pose_quat(pb_ft, foot_dir, foot_up)
    bpy.context.view_layer.update()


def curl_pose_fingers(rig, side_tag, curl_rad, splay=0.0):
    s = 1.0 if side_tag == "R" else -1.0
    for idx, fname in enumerate(["Index", "Middle", "Ring", "Pinky"]):
        sp = (1.5 - idx) * splay
        for seg, mult in [("1", 0.85), ("2", 1.05), ("3", 0.80)]:
            pb = rig.pose.bones[f"{fname}{seg}_{side_tag}"]
            # Bone +Y is distal, +Z is dorsum, -Z is palm -> negative X angle curls into palm (-Z)!
            pb.rotation_quaternion = Euler((-curl_rad * mult, 0.0, sp * s if seg == "1" else 0.0), "XYZ").to_quaternion()
    for seg, mult in [("1", 0.45), ("2", 0.70), ("3", 0.65)]:
        pb = rig.pose.bones[f"Thumb{seg}_{side_tag}"]
        pb.rotation_quaternion = Euler((-curl_rad * mult * 0.65, 0.0, s * curl_rad * mult * 0.45), "XYZ").to_quaternion()


def start_action(rig, name):
    if not rig.animation_data:
        rig.animation_data_create()
    act = bpy.data.actions.new(name=name)
    act.use_fake_user = True
    rig.animation_data.action = act
    if hasattr(rig.animation_data, "action_slot"):
        if hasattr(act, "slots") and len(act.slots) == 0:
            slot = act.slots.new(id_type="OBJECT", name=rig.name)
            rig.animation_data.action_slot = slot
        elif hasattr(act, "slots") and len(act.slots) > 0:
            rig.animation_data.action_slot = act.slots[0]
    return act


def key_all_bones(rig, frame):
    for pb in rig.pose.bones:
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        if pb.name == "Pelvis":
            pb.keyframe_insert(data_path="location", frame=frame)


def push_to_nla(rig, act):
    track = rig.animation_data.nla_tracks.new()
    track.name = act.name
    strip = track.strips.new(act.name, int(act.frame_range[0]), act)
    strip.name = act.name
    track.mute = True  # Muted in rest file; glTF exports every NLA track as its own clip!


def author_all_animations(rig):
    bpy.context.scene.render.fps = 30

    # 1) Idle_Stand
    act_idle = start_action(rig, "Idle_Stand")
    for i, fr in enumerate(range(0, 61, 15)):
        reset_pose(rig)
        breath = sin((i / 4.0) * 2.0 * pi) * 0.015
        rig.pose.bones["Chest"].rotation_quaternion = Euler((breath, 0, 0)).to_quaternion()
        bpy.context.view_layer.update()
        for side_tag, s in [("R", 1.0), ("L", -1.0)]:
            pose_arm_twist_free(
                rig, side_tag,
                Vector((s * 0.14, -0.02, -0.98)), Vector((s, 0.2, 0.1)),
                Vector((s * 0.04,  0.22 + breath * 2, -0.96)),
                Vector((0.0,       0.26, -0.96)), Vector((s * 0.85, 0.25, 0.35)),
            )
            curl_pose_fingers(rig, side_tag, 0.30)
        pose_leg_world(rig, "L", 0.02, 0.04, 0.0)
        pose_leg_world(rig, "R", -0.01, 0.03, 0.0)
        key_all_bones(rig, fr)
    push_to_nla(rig, act_idle)

    # 2) Walk (natural stride + relaxed hands swinging at lower periphery)
    act_walk = start_action(rig, "Walk")
    for step in range(9):
        fr = step * 4
        ph = (step / 8.0) * 2.0 * pi
        reset_pose(rig)
        sL = sin(ph)
        sR = -sL
        rig.pose.bones["Pelvis"].location = (0, -abs(cos(ph)) * 0.022, 0)
        rig.pose.bones["Pelvis"].rotation_quaternion = Euler((0, 0, sL * 0.04)).to_quaternion()
        rig.pose.bones["Chest"].rotation_quaternion = Euler((-0.02, 0, -sL * 0.05)).to_quaternion()
        bpy.context.view_layer.update()

        knee_L = 0.08 + max(0.0, -cos(ph)) * 0.56
        knee_R = 0.08 + max(0.0,  cos(ph)) * 0.56
        pose_leg_world(rig, "L", sL * 0.45, knee_L, sL * 0.15)
        pose_leg_world(rig, "R", sR * 0.45, knee_R, sR * 0.15)

        for side_tag, s, arm_sw in [("L", -1.0, sR), ("R", 1.0, sL)]:
            pose_arm_twist_free(
                rig, side_tag,
                Vector((s * 0.15, arm_sw * 0.28, -0.95)), Vector((s, 0.2, 0.2)),
                Vector((-s * 0.08, 0.42 + arm_sw * 0.34, -0.82 + max(0.0, arm_sw) * 0.28)),
                Vector((-s * 0.08, 0.46 + arm_sw * 0.34, -0.78 + max(0.0, arm_sw) * 0.28)),
                Vector((s * 0.85, 0.25, 0.40)),
            )
            curl_pose_fingers(rig, side_tag, 0.34)
        key_all_bones(rig, fr)
    push_to_nla(rig, act_walk)

    # 3) Run
    act_run = start_action(rig, "Run")
    for step in range(9):
        fr = step * 3
        ph = (step / 8.0) * 2.0 * pi
        reset_pose(rig)
        sL = sin(ph)
        sR = -sL
        rig.pose.bones["Pelvis"].location = (0, sin(ph * 2.0) * 0.03, 0)
        rig.pose.bones["Chest"].rotation_quaternion = Euler((-0.08, 0, -sL * 0.08)).to_quaternion()
        bpy.context.view_layer.update()

        pose_leg_world(rig, "L", sL * 0.72, 0.18 + max(0.0, -cos(ph)) * 0.98, sL * 0.22)
        pose_leg_world(rig, "R", sR * 0.72, 0.18 + max(0.0,  cos(ph)) * 0.98, sR * 0.22)

        for side_tag, s, arm_sw in [("L", -1.0, sR), ("R", 1.0, sL)]:
            pose_arm_twist_free(
                rig, side_tag,
                Vector((s * 0.18, arm_sw * 0.44, -0.88)), Vector((s, 0.1, 0.3)),
                Vector((-s * 0.15, 0.72 + arm_sw * 0.34, -0.18 + max(0.0, arm_sw) * 0.42)),
                Vector((-s * 0.16, 0.76 + arm_sw * 0.34, -0.12 + max(0.0, arm_sw) * 0.42)),
                Vector((s * 0.80, 0.10, 0.55)),
            )
            curl_pose_fingers(rig, side_tag, 0.65)
        key_all_bones(rig, fr)
    push_to_nla(rig, act_run)

    # 4) Swim_Breaststroke — prominent 1st-person breaststroke reach, catch, outsweep & tuck!
    act_swim = start_action(rig, "Swim_Breaststroke")
    swim_keys = [
        # (fr, upper_dir, fore_dir, hand_dir, dorsum_up_z, curl, splay, hip_ang, knee_ang)
        (0,  (-0.06, 0.94, -0.10), (-0.28, 0.94, 0.12), (-0.12, 0.98, 0.10), (-0.18, 0.0, 0.98), 0.06, 0.00, -0.12, 0.16),
        (10, ( 0.18, 0.92, -0.12), (-0.04, 0.95, 0.08), ( 0.14, 0.96, 0.04), (-0.45, 0.0, 0.89), 0.12, 0.035, -0.08, 0.26),
        (23, ( 0.72, 0.52, -0.28), ( 0.42, 0.76, -0.24), ( 0.36, 0.74, -0.36), (-0.50, 0.30, 0.81), 0.18, 0.045, 0.28, 0.85),
        (36, ( 0.28, 0.42, -0.56), (-0.34, 0.82, -0.06), (-0.20, 0.92, 0.02), ( 0.15, 0.0, 0.98), 0.10, 0.01, -0.22, 0.14),
        (48, (-0.06, 0.94, -0.10), (-0.28, 0.94, 0.12), (-0.12, 0.98, 0.10), (-0.18, 0.0, 0.98), 0.06, 0.00, -0.12, 0.16),
    ]
    for fr, u_d, f_d, h_d, dorsum, f_curl, f_splay, h_ang, k_ang in swim_keys:
        reset_pose(rig)
        for side_tag, s in [("R", 1.0), ("L", -1.0)]:
            pose_arm_twist_free(
                rig, side_tag,
                Vector((s * u_d[0], u_d[1], u_d[2])), Vector((s * 0.35, 0.0, 0.94)),
                Vector((s * f_d[0], f_d[1], f_d[2])),
                Vector((s * h_d[0], h_d[1], h_d[2])),
                Vector((s * dorsum[0], dorsum[1], dorsum[2])),
            )
            curl_pose_fingers(rig, side_tag, f_curl, splay=f_splay)
        pose_leg_world(rig, "L", h_ang, k_ang, -0.38)
        pose_leg_world(rig, "R", h_ang, k_ang, -0.38)
        key_all_bones(rig, fr)
    push_to_nla(rig, act_swim)

    # 5) Swim_Tread — gentle stationary sculling with palms facing down (-Z)
    act_tread = start_action(rig, "Swim_Tread")
    for step in range(9):
        fr = step * 6
        ph = (step / 8.0) * 2.0 * pi
        reset_pose(rig)
        for side_tag, s, off in [("R", 1.0, 0.0), ("L", -1.0, pi)]:
            sw = sin(ph + off)
            pose_arm_twist_free(
                rig, side_tag,
                Vector((s * (0.45 + 0.12 * sw), 0.55, -0.45)), Vector((s * 0.4, 0.0, 0.9)),
                Vector((s * (-0.06 + 0.24 * sw), 0.85, -0.15)),
                Vector((s * (0.04 + 0.28 * sw), 0.90, -0.12)),
                Vector((-s * 0.22 * sw, 0.0, 0.97)),
            )
            curl_pose_fingers(rig, side_tag, 0.14, splay=0.03)
        pose_leg_world(rig, "L", 0.18 * sin(ph), 0.36 + 0.16 * cos(ph), -0.32)
        pose_leg_world(rig, "R", -0.18 * sin(ph), 0.36 - 0.16 * cos(ph), -0.32)
        key_all_bones(rig, fr)
    push_to_nla(rig, act_tread)

    # 6) Boat_Sit — thighs extend FORWARD (+Y) horizontally over the wooden bench, shins drop down (-Z)!
    act_sit = start_action(rig, "Boat_Sit")
    for i, fr in enumerate((0, 20, 40)):
        reset_pose(rig)
        breath = sin((i / 2.0) * pi) * 0.012
        rig.pose.bones["Spine"].rotation_quaternion = Euler((-0.03 + breath, 0, 0)).to_quaternion()
        bpy.context.view_layer.update()
        # hip_flex = +1.48 rad (horizontal forward +Y!), knee_flex = +1.48 rad (shin vertical -Z!)
        pose_leg_world(rig, "L", 1.48, 1.48, 0.02)
        pose_leg_world(rig, "R", 1.48, 1.48, 0.02)
        # Left hand resting relaxed palm-down right on top of left knee/thigh
        pose_arm_twist_free(
            rig, "L",
            Vector((-0.08, 0.24, -0.96)), Vector((-0.8, 0.1, 0.5)),
            Vector(( 0.14, 0.72, -0.68)),
            Vector(( 0.06, 0.88, -0.46)),
            Vector((-0.12, 0.25, 0.96)),
        )
        # Right hand gripping outboard tiller handle
        pose_arm_twist_free(
            rig, "R",
            Vector(( 0.22, -0.06, -0.97)), Vector((0.8, -0.1, 0.5)),
            Vector(( 0.06,  0.58, -0.80)),
            Vector(( 0.00,  0.80, -0.58)),
            Vector(( 0.85,  0.20, 0.45)),
        )
        curl_pose_fingers(rig, "L", 0.36)
        curl_pose_fingers(rig, "R", 0.85)
        key_all_bones(rig, fr)
    push_to_nla(rig, act_sit)

    rig.animation_data.action = None
    reset_pose(rig)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    skin_mat = build_skin_material()
    shirt_mat = build_shirt_material()
    shorts_mat = build_shorts_material()
    fin_mat = build_simple_pbr("Pescador_Nadadeira", (0.07, 0.16, 0.24), roughness=0.38)
    fin_accent = build_simple_pbr("Pescador_Nadadeira_Turquesa", (0.12, 0.56, 0.58), roughness=0.34)

    shirt_obj = build_seamless_shirt(shirt_mat)
    shorts_obj = build_seamless_shorts(shorts_mat)
    skin_obj = build_seamless_skin_limbs(skin_mat)
    fins_obj = build_diving_fins(fin_mat, fin_accent)

    rig = build_armature_and_skin([shirt_obj, shorts_obj, skin_obj, fins_obj])
    build_handheld_props()
    author_all_animations(rig)

    bpy.context.preferences.filepaths.save_version = 0
    blend_path = OUT_DIR / "pescador-bonfim.blend"
    glb_path = OUT_DIR / "pescador-bonfim.glb"

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips_merged_animation_name="Action",
        export_def_bones=False,
        export_skins=True,
        export_yup=True,
        export_apply=False,
    )
    print(f"Exported {glb_path} ({glb_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
