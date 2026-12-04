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


def _create_hero_head(collection: bpy.types.Collection) -> bpy.types.Object:
    mesh = bpy.data.meshes.new("Hero_Head_Mesh")
    obj = bpy.data.objects.new("Hero_Head", mesh)
    collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.115)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Elongate slightly vertically, flatten front (+Y facing in Blender -> -Z in glTF), sharpen V-chin
        v.co.x = x * 0.92
        v.co.z = z * 1.18
        if y < -0.02:
            # Flatten front face plane slightly and taper lower jaw / pointed V-chin
            v.co.y = -0.02 + (y + 0.02) * 0.65
        if z < -0.02:
            jaw_t = min(1.0, abs(z + 0.02) / 0.11)
            v.co.x *= 1.0 - 0.58 * jaw_t
            if y < 0.0:
                v.co.y -= 0.012 * jaw_t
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


def build_hero_kit(out_glb: Path) -> Path:
    _clear_scene()
    col = bpy.data.collections.new("VoidmetricHeroKit")
    bpy.context.scene.collection.children.link(col)

    _create_hero_head(col)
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
    parser = argparse.ArgumentParser(description="Build Voidmetric Blender 4.5 hero head+hand+socket GLB")
    parser.add_argument("--out-glb", required=True, help="Output .glb path")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = _parse_args()
    dest = build_hero_kit(Path(args.out_glb).resolve())
    print(f"HERO_KIT_EXPORTED={dest}")
