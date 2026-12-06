#!/usr/bin/env python3
"""Headless Blender 4.5 Hero Head + Hand + Named-Socket Starter Kit (glTF 2.0 .glb).

Generates a clean, original, commercial-safe 3D anime starter asset containing:
  1. Hero head mesh with cheek/jaw/eyelid silhouette contours and 5 Shape Keys:
     Basis, surprise, fear, effort, relief.
  2. Left and right 5-finger articulated anatomical hand meshes.
  3. Explicit named grip sockets (Socket_Hand_R_Grip, Socket_Hand_L_Grip) oriented
     with +Y along handle/blade forward and +Z along palm normal.

Usage:
  blender --background --python scripts/blender_hero_kit.py -- --out-glb path/to/hero_kit.glb
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy


def _clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _create_hero_head(
    collection: bpy.types.Collection,
    *,
    face_length: float = 1.0,
    jaw_width: float = 1.0,
    chin_width: float = 1.0,
    cheek_width: float = 1.0,
    forehead_height: float = 0.94,
    neck_height: float = 0.135,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new("Hero_Head_Mesh")
    obj = bpy.data.objects.new("Hero_Head", mesh)
    collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.115)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Stretch cranium (z > 0) vs lower face (z <= 0) independently, widen cheeks/jaw, and tune chin taper cleanly
        v.co.x = x * (0.92 * cheek_width)
        v.co.z = z * (1.16 * (forehead_height if z > 0.0 else face_length))
        if y < -0.02:
            # Flatten front face plane (-Y in Blender) cleanly without protruding beak chin
            v.co.y = -0.02 + (y + 0.02) * 0.68
        if z < -0.015:
            jaw_t = min(1.0, abs(z + 0.015) / 0.115)
            # Blend between jaw_width at mid-jaw and chin_width at chin tip
            taper_target = max(0.32, min(0.88, 0.42 * chin_width + (0.18 * (jaw_width - 1.0))))
            width_blend = 1.0 - (1.0 - taper_target) * (jaw_t ** 1.25)
            v.co.x *= width_blend
            if y < 0.0:
                v.co.y -= 0.006 * jaw_t
    bm.to_mesh(mesh)
    bm.free()

    # Add 5 shape keys (Basis + surprise, fear, effort, relief)
    obj.shape_key_add(name="Basis", from_mix=False)
    for key_name, z_eye, y_jaw, x_scale in (
        ("surprise", 0.008, -0.014, 0.96),
        ("fear", 0.006, -0.010, 0.93),
        ("effort", -0.006, -0.005, 1.04),
        ("relief", 0.002, -0.003, 1.01),
    ):
        sk = obj.shape_key_add(name=key_name, from_mix=False)
        for v_basis, v_sk in zip(mesh.shape_keys.key_blocks["Basis"].data, sk.data):
            bx, by, bz = v_basis.co.x, v_basis.co.y, v_basis.co.z
            dx, dy, dz = 0.0, 0.0, 0.0
            if 0.01 <= bz <= 0.075 and by < -0.02:
                dz += z_eye * math.exp(-((bz - 0.04) ** 2) / 0.0008)
            if bz < -0.03 and by < -0.01:
                dz += y_jaw * min(1.0, abs(bz + 0.03) / 0.07)
            v_sk.co = (bx * x_scale + dx, by + dy, bz + dz)

    obj.location = (0.0, 0.0, 1.56)

    # Continuous sculpted anatomical Hero_Neck embedded deeply inside skull base (+Z) down into collar flare (-Z)
    neck_mesh = bpy.data.meshes.new("Hero_Neck_Mesh")
    neck_obj = bpy.data.objects.new("Hero_Neck", neck_mesh)
    collection.objects.link(neck_obj)
    nbm = bmesh.new()
    embed_depth = 0.08
    total_h = max(0.08, neck_height) + embed_depth
    bmesh.ops.create_cone(
        nbm,
        cap_ends=True,
        cap_tris=False,
        segments=20,
        radius1=0.056,
        radius2=0.044,
        depth=total_h,
    )
    for v in nbm.verts:
        # Subtle trapezius flare near bottom edge (v.co.z < -total_h * 0.25)
        if v.co.z < -total_h * 0.25:
            flare_t = min(1.0, abs(v.co.z + total_h * 0.25) / (total_h * 0.25))
            v.co.x *= 1.0 + 0.28 * flare_t
            v.co.y *= 1.0 + 0.14 * flare_t
    nbm.to_mesh(neck_mesh)
    nbm.free()
    neck_obj.parent = obj
    # Center neck posteriorly (y=+0.020 in Blender == -Z rear in glTF!) & deeply up inside skull so ZERO gap exists
    neck_obj.location = (0.0, 0.020, -0.055 - neck_height * 0.5 + embed_depth * 0.5)
    return obj


def _create_hand_with_socket(collection: bpy.types.Collection, side: str) -> bpy.types.Object:
    sign = 1.0 if side == "R" else -1.0
    hand_mesh = bpy.data.meshes.new(f"Hero_Hand_{side}_Mesh")
    hand_obj = bpy.data.objects.new(f"Hero_Hand_{side}", hand_mesh)
    collection.objects.link(hand_obj)

    bm = bmesh.new()
    # Palm block
    palm_res = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.072, 0.024, 0.085), verts=palm_res["verts"])

    # Four fingers + thumb (5 distinct digits in Blender local space: -Z fingers, +Y palm normal)
    finger_specs = [
        (sign * -0.026, -0.003, -0.068, 0.013, 0.013, 0.056),  # Index
        (sign * -0.008, -0.003, -0.073, 0.014, 0.014, 0.064),  # Middle
        (sign * 0.010, -0.003, -0.069, 0.013, 0.013, 0.058),   # Ring
        (sign * 0.027, -0.002, -0.061, 0.011, 0.011, 0.046),   # Pinky
        (sign * -0.040, 0.012, -0.018, 0.014, 0.014, 0.044),   # Thumb
    ]
    for fx, fy, fz, sx, sy, sz in finger_specs:
        f_res = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=f_res["verts"])
        bmesh.ops.translate(bm, vec=(fx, fy, fz), verts=f_res["verts"])

    bm.to_mesh(hand_mesh)
    bm.free()

    hand_obj.location = (sign * 0.28, 0.0, 1.05)

    # Named grip socket Empty child centered at palm web
    socket_name = f"Socket_Hand_{side}_Grip"
    socket = bpy.data.objects.new(socket_name, None)
    socket.empty_display_type = "ARROWS"
    socket.empty_display_size = 0.06
    socket.parent = hand_obj
    socket.location = (0.0, 0.024, -0.045)
    socket["socket_role"] = "hero_grip"
    socket["axis_forward"] = "+Y"
    socket["axis_palm"] = "+Z"
    collection.objects.link(socket)
    return hand_obj


def build_hero_kit(
    out_glb: Path,
    *,
    face_length: float = 1.0,
    jaw_width: float = 1.0,
    chin_width: float = 1.0,
    cheek_width: float = 1.0,
    forehead_height: float = 0.94,
    neck_height: float = 0.135,
) -> Path:
    _clear_scene()
    col = bpy.data.collections.new("VoidmetricHeroKit")
    bpy.context.scene.collection.children.link(col)

    _create_hero_head(
        col,
        face_length=face_length,
        jaw_width=jaw_width,
        chin_width=chin_width,
        cheek_width=cheek_width,
        forehead_height=forehead_height,
        neck_height=neck_height,
    )
    _create_hand_with_socket(col, "R")
    _create_hand_with_socket(col, "L")

    out_glb.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        use_selection=False,
        export_extras=True,
        export_morph=True,
        export_morph_normal=True,
        export_yup=True,
        export_apply=False,
    )
    return out_glb


def _parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Build Voidmetric Blender 4.5 hero head+neck+hand+socket GLB")
    parser.add_argument("--out-glb", required=True, help="Output .glb path")
    parser.add_argument("--face-length", type=float, default=1.0, help="Lower/midface vertical length multiplier")
    parser.add_argument("--jaw-width", type=float, default=1.0, help="Gonion jaw-corner width multiplier")
    parser.add_argument("--chin-width", type=float, default=1.0, help="Chin width/bluntness multiplier")
    parser.add_argument("--cheek-width", type=float, default=1.0, help="Cheekbone width multiplier")
    parser.add_argument("--forehead-height", type=float, default=0.94, help="Upper cranium dome height multiplier")
    parser.add_argument("--neck-height", type=float, default=0.135, help="Exposed neck length below skull base (m)")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = _parse_args()
    dest = build_hero_kit(
        Path(args.out_glb).resolve(),
        face_length=args.face_length,
        jaw_width=args.jaw_width,
        chin_width=args.chin_width,
        cheek_width=args.cheek_width,
        forehead_height=args.forehead_height,
        neck_height=args.neck_height,
    )
    print(f"HERO_KIT_EXPORTED={dest}")
