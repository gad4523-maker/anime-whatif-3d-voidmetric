#!/usr/bin/env python3
"""
Voidmetric v7.0 — Automated AI Image -> Layered Articulated SVG Puppet Forger.

Takes a clean 2D bold-ink anime character PNG/JPG (A-pose on solid white/flat background) plus optional
same-framing expression edit images (--expr-shock, --expr-intense, --expr-smirk, --expr-wince, --expr-shout)
and outputs ONE clean, multi-color layered `.svg` with semantic `<g id="...">` groups and exact pixel-calibrated
joint pivots (`data-pivot-x`, `data-pivot-y`) ready for `loadLayeredSVGPuppet()` in `puppet2d_core.ts`!

Semantic layers generated:
  - leg_L, leg_R (split around crotch/hip with rounded hip overlap)
  - torso (chest/waist/pelvis body)
  - arm_L, arm_R (arms cut diagonally from shoulder corners to armpit valleys with rounded shoulder caps!)
  - head (base head + neck collar overlap)
  - face_<expr> (optional aligned full-head expression layers for zero-seam expression swaps!)
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image

try:
    import vtracer  # type: ignore
except Exception:
    vtracer = None


CANVAS_W = 600
CANVAS_H = 1000


def _extract_foreground_rgba(img_path: Path, bg_thresh: int = 24) -> np.ndarray:
    """Remove exterior flat background (e.g. pure white) via border flood-fill, preserving interior whites."""
    pil = Image.open(img_path).convert("RGBA")
    arr = np.array(pil, dtype=np.uint8)
    h, w = arr.shape[:2]

    # If image already has meaningful transparency, respect it directly
    alpha_min = int(arr[:, :, 3].min())
    if alpha_min < 200 and float((arr[:, :, 3] < 128).mean()) > 0.12:
        return arr

    rgb = arr[:, :, :3].astype(np.int16)
    # Estimate background color from the 4 corners (median)
    corners = np.vstack([
        rgb[0:8, 0:8].reshape(-1, 3),
        rgb[0:8, w - 8 : w].reshape(-1, 3),
        rgb[h - 8 : h, 0:8].reshape(-1, 3),
        rgb[h - 8 : h, w - 8 : w].reshape(-1, 3),
    ])
    bg_col = np.median(corners, axis=0)

    diff = np.max(np.abs(rgb - bg_col[None, None, :]), axis=2)
    is_bg_cand = (diff <= bg_thresh).astype(np.uint8)

    # Flood-fill ONLY background pixels connected to image borders so white shirts/eyes stay 100% opaque!
    num_labels, labels = cv2.connectedComponents(is_bg_cand, connectivity=4)
    border_labels = set(np.unique(labels[0, :]).tolist())
    border_labels.update(np.unique(labels[h - 1, :]).tolist())
    border_labels.update(np.unique(labels[:, 0]).tolist())
    border_labels.update(np.unique(labels[:, w - 1]).tolist())
    border_labels.discard(0)

    ext_bg = np.isin(labels, list(border_labels))
    fg_mask = (~ext_bg).astype(np.uint8) * 255

    # Remove tiny isolated specks outside main character
    n_fg, fg_labels, fg_stats, _ = cv2.connectedComponentsWithStats(fg_mask, connectivity=8)
    if n_fg > 1:
        areas = fg_stats[1:, cv2.CC_STAT_AREA]
        max_area = int(areas.max())
        keep_mask = np.zeros_like(fg_mask)
        for lbl in range(1, n_fg):
            if fg_stats[lbl, cv2.CC_STAT_AREA] >= max(64, int(max_area * 0.008)):
                keep_mask[fg_labels == lbl] = 255
        fg_mask = keep_mask

    # Gentle anti-halo edge erosion (1 px) + smooth alpha feather
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    fg_eroded = cv2.erode(fg_mask, kernel, iterations=1)
    # Keep dark ink pixels near border crisp
    luma = (0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2])
    fg_clean = np.where((fg_mask > 0) & ((fg_eroded > 0) | (luma < 160)), 255, 0).astype(np.uint8)

    out = arr.copy()
    out[:, :, 3] = fg_clean
    return out


def _normalize_to_canvas(rgba: np.ndarray, target_w: int = CANVAS_W, target_h: int = CANVAS_H) -> tuple[np.ndarray, tuple[int, int, int, int]]:
    """Crop tightly around foreground and place centered on target_w x target_h with feet at y = target_h - 16."""
    alpha = rgba[:, :, 3]
    ys, xs = np.where(alpha > 127)
    if len(xs) == 0:
        raise ValueError("Foreground extraction produced an empty alpha mask.")
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = rgba[y0:y1, x0:x1]

    cw, ch = x1 - x0, y1 - y0
    pad_top = 28
    pad_bot = 16
    pad_side = 24
    scale = min((target_h - pad_top - pad_bot) / max(1, ch), (target_w - pad_side * 2) / max(1, cw))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    resized = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    canvas = np.zeros((target_h, target_w, 4), dtype=np.uint8)
    ox = (target_w - nw) // 2
    oy = target_h - pad_bot - nh
    canvas[oy : oy + nh, ox : ox + nw] = resized
    return canvas, (ox, oy, ox + nw, oy + nh)


def _segment_body_parts(
    canvas: np.ndarray,
    bbox: tuple[int, int, int, int],
) -> tuple[dict[str, np.ndarray], dict[str, tuple[float, float]]]:
    """
    Segment normalized A-pose character RGBA (600x1000) into overlapping anatomical layers:
      leg_L, leg_R, torso, arm_L, arm_R, head
    and return exact normalized (px/W, py/H) joint pivots!
    """
    h, w = canvas.shape[:2]
    x0, y0, x1, y1 = bbox
    ch = max(1, y1 - y0)
    fg = (canvas[:, :, 3] > 127).astype(np.uint8)

    # Center X from upper-body silhouette mass
    mid_band = fg[y0 + int(ch * 0.25) : y0 + int(ch * 0.55), :]
    _, mxs = np.where(mid_band > 0)
    cx = int(round(float(np.median(mxs)))) if len(mxs) else w // 2

    # 1. Detect Neck Pinch Y (narrowest continuous central span in 14%..37% of character height —
    #    handles both realistic anime proportions ~18-24% AND oversized stickman/cartoon heads ~28-35%!)
    ny_lo = y0 + int(ch * 0.14)
    ny_hi = y0 + int(ch * 0.37)
    row_widths = fg.sum(axis=1)
    neck_scores = np.full(h, 1e9, dtype=np.float64)
    for ry in range(ny_lo, min(h, ny_hi)):
        if fg[ry, cx] == 0:
            continue
        # Measure continuous foreground span crossing cx
        lx = cx
        while lx > x0 and fg[ry, lx - 1] > 0:
            lx -= 1
        rx = cx
        while rx < x1 - 1 and fg[ry, rx + 1] > 0:
            rx += 1
        center_span = rx - lx + 1
        # Combine center span (primary) with total row width (tie-breaker against hanging hair tips)
        neck_scores[ry] = center_span * 1.0 + float(row_widths[ry]) * 0.15
    y_neck = ny_lo + int(np.argmin(neck_scores[ny_lo:ny_hi]))
    # Measure neck continuous half-width at y_neck
    nlx = cx
    while nlx > x0 and fg[y_neck, nlx - 1] > 0:
        nlx -= 1
    nrx = cx
    while nrx < x1 - 1 and fg[y_neck, nrx + 1] > 0:
        nrx += 1
    neck_span_w = max(24, nrx - nlx + 1)

    # 2. Detect Crotch / Hip Split Y (highest row in 44%..78% where a persistent central gap splits 2 legs!)
    hy_lo = max(y_neck + int(ch * 0.18), y0 + int(ch * 0.44))
    hy_hi = y0 + int(ch * 0.78)
    y_crotch = y0 + int(ch * 0.56)
    for ry in range(hy_lo, min(h - 8, hy_hi)):
        band = fg[ry, max(0, cx - 14) : min(w, cx + 14)]
        if int(band.min()) == 0:
            # Verify foreground exists on BOTH sides of the gap AND gap persists downward for >= 6 rows
            left_has = int(fg[ry, x0 : cx - 2].sum()) > 10
            right_has = int(fg[ry, cx + 2 : x1].sum()) > 10
            if left_has and right_has:
                persists = all(
                    int(fg[ry + dy, max(0, cx - 14) : min(w, cx + 14)].min()) == 0
                    for dy in range(1, 7)
                )
                if persists:
                    y_crotch = ry
                    break
    y_hip = max(y_neck + int(ch * 0.15), y_crotch - int(ch * 0.032))

    # 3. Detect Armpit Valleys (first persistent gap separating central torso from each arm below y_neck!)
    ay_lo = max(y_neck + int(ch * 0.045), y0 + int(ch * 0.25))
    ay_hi = min(y_crotch - 2, y0 + int(ch * 0.64))
    armpit_l: tuple[int, int] | None = None  # viewer-right (+X in canvas, character's left!)
    armpit_r: tuple[int, int] | None = None  # viewer-left (-X in canvas, character's right!)

    def _find_side_gap(row_y: int, step: int, limit_x: int) -> tuple[int, int] | None:
        """Walk outward from cx along row_y; return (gap_x, outer_arm_x) if torso->gap->arm exists."""
        row = fg[row_y, :]
        in_torso = True
        gap_x = None
        for rx in range(cx, limit_x, step):
            if in_torso and row[rx] == 0:
                in_torso = False
                gap_x = rx
            elif not in_torso and row[rx] > 0:
                if gap_x is not None and abs(gap_x - cx) > int(ch * 0.055):
                    return (gap_x, rx)
                return None
        return None

    for ry in range(ay_lo, min(h - 6, ay_hi)):
        if armpit_r is None:
            res_r = _find_side_gap(ry, -1, x0)
            if res_r is not None:
                # Confirm gap persists downward for >= 5 rows so collar notches don't false-trigger
                if all(_find_side_gap(ry + dy, -1, x0) is not None for dy in range(1, 6)):
                    armpit_r = (res_r[0], ry)
        if armpit_l is None:
            res_l = _find_side_gap(ry, 1, x1)
            if res_l is not None:
                if all(_find_side_gap(ry + dy, 1, x1) is not None for dy in range(1, 6)):
                    armpit_l = (res_l[0], ry)
        if armpit_l is not None and armpit_r is not None:
            break

    # Fallback symmetric estimates if arms are unusually close
    torso_half_est = max(46, int(ch * 0.095))
    if armpit_r is None:
        armpit_r = (cx - torso_half_est, y_neck + int(ch * 0.10))
    if armpit_l is None:
        armpit_l = (cx + torso_half_est, y_neck + int(ch * 0.10))

    # 4. Walk straight UP from each armpit column to find the exact top surface of each shoulder!
    def _find_shoulder_top(ax: int, ay: int) -> int:
        sy = ay
        while sy > y_neck + 2 and fg[sy - 1, ax] > 0:
            sy -= 1
        # If the armpit column itself was already on the background edge, nudge 6px toward cx to trace up shoulder
        if sy >= ay - 4:
            probe_x = ax + (8 if ax < cx else -8)
            probe_x = max(x0, min(x1 - 1, probe_x))
            sy = ay
            while sy > y_neck + 2 and fg[sy - 1, probe_x] > 0:
                sy -= 1
        return max(y_neck + 2, sy)

    y_sh_top_r = _find_shoulder_top(armpit_r[0], armpit_r[1])
    y_sh_top_l = _find_shoulder_top(armpit_l[0], armpit_l[1])
    y_sh_top = min(y_sh_top_r, y_sh_top_l)

    # Shoulder pivot sits squarely inside the shoulder cap between y_sh_top and armpit_y
    sh_r_x = int(armpit_r[0] - max(2, int(ch * 0.008)))  # viewer-left shoulder pivot (character's right)
    sh_l_x = int(armpit_l[0] + max(2, int(ch * 0.008)))  # viewer-right shoulder pivot (character's left)
    sh_y = int(y_sh_top + (min(armpit_r[1], armpit_l[1]) - y_sh_top) * 0.50)

    # 5. Barrier-Cut Connected-Component Segmentation!
    #    Drawing thin cut barriers at the neck and shoulder seams cleanly isolates the ENTIRE arm_R and arm_L
    #    (even when hands hang below the hips/waist!) from torso and legs!
    fg_cut = (fg * 255).copy()
    # Neck barrier across full width
    cv2.line(fg_cut, (0, y_neck), (w - 1, y_neck), 0, thickness=3)
    # Shoulder seam barriers from top of shoulder (just inward of armpit_x) down through armpit gap!
    sh_in_r = min(cx - 10, armpit_r[0] + max(4, int(ch * 0.006)))
    sh_in_l = max(cx + 10, armpit_l[0] - max(4, int(ch * 0.006)))
    cv2.line(fg_cut, (sh_in_r, max(0, y_sh_top_r - 3)), (armpit_r[0], armpit_r[1] + 2), 0, thickness=3)
    cv2.line(fg_cut, (sh_in_l, max(0, y_sh_top_l - 3)), (armpit_l[0], armpit_l[1] + 2), 0, thickness=3)

    n_cc, cc_labels, cc_stats, _ = cv2.connectedComponentsWithStats(fg_cut, connectivity=4)

    def _pick_arm_component(armpit_pt: tuple[int, int], step: int) -> np.ndarray:
        """Find the connected component immediately outside the armpit gap (the whole arm + hand!)."""
        ax, ay = armpit_pt
        out_mask = np.zeros((h, w), dtype=np.uint8)
        for dy in (4, 10, 18, 28, -4):
            ry = max(y_sh_top, min(h - 1, ay + dy))
            for dx in range(2, int(ch * 0.22)):
                rx = ax + step * dx
                if rx < 0 or rx >= w:
                    break
                lbl = int(cc_labels[ry, rx])
                if lbl > 0 and cc_stats[lbl, cv2.CC_STAT_AREA] > 200:
                    out_mask[cc_labels == lbl] = 255
                    return out_mask
        return out_mask

    arm_r_mask = _pick_arm_component(armpit_r, -1)
    arm_l_mask = _pick_arm_component(armpit_l, +1)

    # Central torso component seeded at chest center (cx, midpoint between neck and hip)
    torso_mask = np.zeros((h, w), dtype=np.uint8)
    chest_y = max(y_neck + 6, min(y_hip - 6, (y_neck + y_hip) // 2))
    torso_lbl = int(cc_labels[chest_y, cx])
    if torso_lbl > 0:
        torso_mask[cc_labels == torso_lbl] = 255
    else:
        torso_mask[y_neck : y_crotch + 8, armpit_r[0] : armpit_l[0] + 1] = (
            fg[y_neck : y_crotch + 8, armpit_r[0] : armpit_l[0] + 1] * 255
        )
    # Clip torso cleanly to above crotch + small overlap (and remove arms if connected)
    torso_mask[: max(0, y_neck - 4), :] = 0
    torso_mask[min(h, y_crotch + 6) :, :] = 0
    torso_mask = cv2.bitwise_and(torso_mask, cv2.bitwise_not(arm_r_mask))
    torso_mask = cv2.bitwise_and(torso_mask, cv2.bitwise_not(arm_l_mask))
    # Restore any 3px seam pixels along shoulder cut onto torso so torso has solid backing behind rotating arms
    seam_fill = np.zeros((h, w), dtype=np.uint8)
    cv2.line(seam_fill, (sh_in_r, max(0, y_sh_top_r - 2)), (armpit_r[0], armpit_r[1] + 2), 255, thickness=5)
    cv2.line(seam_fill, (sh_in_l, max(0, y_sh_top_l - 2)), (armpit_l[0], armpit_l[1] + 2), 255, thickness=5)
    torso_mask = cv2.bitwise_or(torso_mask, cv2.bitwise_and(seam_fill, fg * 255))
    torso_mask = cv2.bitwise_and(torso_mask, fg * 255)

    # Add rounded shoulder overlap caps on arms (clipped to fg) so rotating arms never cracks open a gap!
    cap_rad = max(12, int(ch * 0.020))
    cv2.circle(arm_r_mask, (sh_r_x, sh_y), cap_rad, 255, -1)
    cv2.circle(arm_l_mask, (sh_l_x, sh_y), cap_rad, 255, -1)
    arm_r_mask = cv2.bitwise_and(arm_r_mask, fg * 255)
    arm_l_mask = cv2.bitwise_and(arm_l_mask, fg * 255)

    # Head mask: everything above y_neck + gentle collar overlap down by ~18 px inside neck span!
    head_mask = np.zeros((h, w), dtype=np.uint8)
    neck_pad = max(10, int(ch * 0.018))
    head_mask[: min(h, y_neck + neck_pad), :] = fg[: min(h, y_neck + neck_pad), :] * 255
    neck_half_w = max(22, int(neck_span_w * 0.62))
    head_mask[y_neck : min(h, y_neck + neck_pad), : max(0, cx - neck_half_w)] = 0
    head_mask[y_neck : min(h, y_neck + neck_pad), min(w, cx + neck_half_w) :] = 0
    # Exclude arms from head just in case
    head_mask = cv2.bitwise_and(head_mask, cv2.bitwise_not(arm_r_mask))
    head_mask = cv2.bitwise_and(head_mask, cv2.bitwise_not(arm_l_mask))
    n_hc, h_lbls, h_stats, _ = cv2.connectedComponentsWithStats(head_mask, connectivity=8)
    if n_hc > 1:
        best_h = 1 + int(np.argmax(h_stats[1:, cv2.CC_STAT_AREA]))
        head_mask = np.where(h_lbls == best_h, 255, 0).astype(np.uint8)

    # Legs (leg_R = viewer-left x < cx, leg_L = viewer-right x >= cx) from y_hip downward (overlap behind torso!)
    yy, xx = np.mgrid[0:h, 0:w]
    legs_fg = np.zeros((h, w), dtype=np.uint8)
    legs_fg[y_hip:, :] = fg[y_hip:, :] * 255
    # Strictly exclude entire arm_R and arm_L (including hanging hands!) from legs!
    legs_fg = cv2.bitwise_and(legs_fg, cv2.bitwise_not(arm_r_mask))
    legs_fg = cv2.bitwise_and(legs_fg, cv2.bitwise_not(arm_l_mask))
    leg_r_mask = np.where(xx < cx, legs_fg, 0).astype(np.uint8)
    leg_l_mask = np.where(xx >= cx, legs_fg, 0).astype(np.uint8)
    # Keep largest connected component per leg so no stray outer specks leak in
    for lm_ref in (leg_r_mask, leg_l_mask):
        n_lc, l_lbls, l_stats, _ = cv2.connectedComponentsWithStats(lm_ref, connectivity=8)
        if n_lc > 1:
            best_l = 1 + int(np.argmax(l_stats[1:, cv2.CC_STAT_AREA]))
            lm_ref[:, :] = np.where(l_lbls == best_l, 255, 0).astype(np.uint8)

    # Detect hand tip centers (bottom-outer 14% of each arm mask) for 3D prop socket placement!
    def _hand_pivot(mask: np.ndarray, default_pt: tuple[int, int]) -> tuple[int, int]:
        ays, axs = np.where(mask > 0)
        if len(ays) < 10:
            return default_pt
        y_cut = int(np.percentile(ays, 86))
        tip_sel = ays >= y_cut
        return int(round(float(np.mean(axs[tip_sel])))), int(round(float(np.mean(ays[tip_sel]))))

    hand_r_pt = _hand_pivot(arm_r_mask, (x0 + 25, y_hip + 30))
    hand_l_pt = _hand_pivot(arm_l_mask, (x1 - 25, y_hip + 30))

    parts: dict[str, np.ndarray] = {}
    for pid, m in (
        ("leg_R", leg_r_mask),
        ("leg_L", leg_l_mask),
        ("torso", torso_mask),
        ("arm_R", arm_r_mask),
        ("arm_L", arm_l_mask),
        ("head", head_mask),
    ):
        part_rgba = canvas.copy()
        part_rgba[:, :, 3] = np.where(m > 127, canvas[:, :, 3], 0).astype(np.uint8)
        parts[pid] = part_rgba

    pivots: dict[str, tuple[float, float]] = {
        "hips": (cx / w, y_hip / h),
        "torso": (cx / w, y_hip / h),
        "head": (cx / w, y_neck / h),
        "arm_R": (sh_r_x / w, sh_y / h),
        "arm_L": (sh_l_x / w, sh_y / h),
        "hand_R": (hand_r_pt[0] / w, hand_r_pt[1] / h),
        "hand_L": (hand_l_pt[0] / w, hand_l_pt[1] / h),
        "leg_R": ((cx - max(22, int(ch * 0.036))) / w, y_hip / h),
        "leg_L": ((cx + max(22, int(ch * 0.036))) / w, y_hip / h),
    }
    return parts, pivots


def _rgb_to_hex(rgb: np.ndarray | tuple[int, int, int]) -> str:
    return f"#{int(rgb[0]):02x}{int(rgb[1]):02x}{int(rgb[2]):02x}"


def _detect_and_blank_face(
    head_rgba: np.ndarray,
    head_pivot_px: tuple[int, int],
) -> tuple[np.ndarray, dict[str, Any]]:
    """
    Detect the character's flat-shaded skin faceplate inside `head_rgba`, auto-sample `skin_color` and
    `eye_color`, and cleanly blank the interior baked eyes/brows/nose/mouth so `puppet2d_core.ts` can
    render live code-driven Canvas2D expressions (all 9 expressions + auto-blink + lip-sync + eye flames!).
    Preserves hat, hair, ears, and crisp outer jawline ink outline 100% untouched.
    """
    h, w = head_rgba.shape[:2]
    fg = (head_rgba[:, :, 3] > 127).astype(np.uint8)
    ys, xs = np.where(fg > 0)
    if len(xs) < 64:
        return head_rgba, {}

    hx0, hx1 = int(xs.min()), int(xs.max()) + 1
    hy0, hy1 = int(ys.min()), int(ys.max()) + 1
    hw = max(1, hx1 - hx0)
    hh = max(1, hy1 - hy0)
    cx = int(head_pivot_px[0])
    neck_y = int(head_pivot_px[1])

    # 1. Sample flat skin color from central cheek/chin zone (excluding black ink & pure white sclera)
    sy0 = max(hy0, hy0 + int(hh * 0.45))
    sy1 = min(neck_y - 2, hy0 + int(hh * 0.88))
    sx0 = max(hx0, cx - int(hw * 0.28))
    sx1 = min(hx1, cx + int(hw * 0.28))
    patch_fg = fg[sy0:sy1, sx0:sx1] > 0
    patch_rgb = head_rgba[sy0:sy1, sx0:sx1, :3][patch_fg]
    if len(patch_rgb) < 40:
        return head_rgba, {}

    luma = 0.299 * patch_rgb[:, 0] + 0.587 * patch_rgb[:, 1] + 0.114 * patch_rgb[:, 2]
    skin_cands = patch_rgb[(luma > 85) & (luma < 244)]
    if len(skin_cands) < 25:
        skin_cands = patch_rgb

    # Find dominant flat color bin via quantized 16-step RGB histogram
    q = (skin_cands // 16).astype(np.int32)
    keys = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
    uniq, counts = np.unique(keys, return_counts=True)
    best_key = int(uniq[int(np.argmax(counts))])
    skin_rgb = np.median(skin_cands[keys == best_key], axis=0).astype(np.uint8)

    # 2. Extract connected face skin region above the chin/neck border
    rgb_f = head_rgba[:, :, :3].astype(np.float32)
    dist = np.linalg.norm(rgb_f - skin_rgb.astype(np.float32)[None, None, :], axis=2)
    skin_mask = ((fg > 0) & (dist <= 34.0)).astype(np.uint8)
    # Keep neck below chin separated so face box tracks the face plate cleanly
    skin_mask[max(0, neck_y - 4) :, :] = 0

    n_sc, sc_lbls, sc_stats, sc_cent = cv2.connectedComponentsWithStats(skin_mask, connectivity=8)
    if n_sc <= 1:
        return head_rgba, {}

    # Pick the largest skin component whose centroid is near head center cx
    best_lbl = 1
    best_score = -1.0
    for lbl in range(1, n_sc):
        area = float(sc_stats[lbl, cv2.CC_STAT_AREA])
        dist_cx = abs(float(sc_cent[lbl][0]) - cx)
        score = area / (1.0 + (dist_cx / max(1.0, hw * 0.25)) ** 2)
        if score > best_score:
            best_score = score
            best_lbl = lbl
    face_skin = (sc_lbls == best_lbl).astype(np.uint8) * 255

    # 3. Fill interior holes (eyes, pupils, eyebrows, nose, mouth) without touching outer jaw/hat/hair ink!
    #    Pad by 2px so border flood-fill cleanly finds the exterior around face_skin.
    pad = np.zeros((h + 2, w + 2), dtype=np.uint8)
    pad[1 : h + 1, 1 : w + 1] = face_skin
    flood = pad.copy()
    cv2.floodFill(flood, np.zeros((h + 4, w + 4), dtype=np.uint8), (0, 0), 128)
    face_filled = np.where(flood[1 : h + 1, 1 : w + 1] == 128, 0, 255).astype(np.uint8)
    holes = cv2.bitwise_and(face_filled, cv2.bitwise_not(face_skin))

    # Also catch any thin eyebrow/eye ink sitting right under bangs inside the inner 74% face span
    fys, fxs = np.where(face_filled > 0)
    if len(fxs) < 64:
        return head_rgba, {}
    fx0, fx1 = int(fxs.min()), int(fxs.max()) + 1
    fy0, fy1 = int(fys.min()), int(fys.max()) + 1
    fw = max(1, fx1 - fx0)
    fh = max(1, fy1 - fy0)

    # Auto-sample iris/eye color from saturated pixels inside the upper 65% of the interior eye holes
    eye_hex = "#2d86d6"
    hole_upper = holes.copy()
    hole_upper[fy0 + int(fh * 0.65) :, :] = 0
    eye_pts = head_rgba[:, :, :3][hole_upper > 0]
    if len(eye_pts) >= 12:
        hsv = cv2.cvtColor(eye_pts.reshape(-1, 1, 3), cv2.COLOR_RGB2HSV).reshape(-1, 3)
        sat_pts = eye_pts[(hsv[:, 1] > 55) & (hsv[:, 2] > 55) & (hsv[:, 2] < 245)]
        if len(sat_pts) >= 8:
            eye_rgb = np.median(sat_pts, axis=0).astype(np.uint8)
            eye_hex = _rgb_to_hex(eye_rgb)

    # Dilate holes by 1px (strictly clamped inside eroded face_filled so jaw outline is NEVER touched!)
    k3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    safe_inner = cv2.erode(face_filled, k3, iterations=1)
    blank_mask = cv2.bitwise_and(cv2.dilate(holes, k3, iterations=1), safe_inner)

    # Also catch temple-touching eyebrows in the upper 38% of the face: any dark/brow pixel strictly
    # bracketed by skin_mask BOTH above (forehead below hat/bangs) and below (above eyes) inside the cheek inset!
    head_luma = (
        0.299 * head_rgba[:, :, 0].astype(np.float32)
        + 0.587 * head_rgba[:, :, 1].astype(np.float32)
        + 0.114 * head_rgba[:, :, 2].astype(np.float32)
    )
    brow_y1 = min(fy1, fy0 + int(fh * 0.40))
    brow_x0 = fx0 + max(5, int(fw * 0.05))
    brow_x1 = fx1 - max(5, int(fw * 0.05))
    brow_mask = np.zeros((h, w), dtype=np.uint8)
    for rx in range(brow_x0, max(brow_x0, brow_x1)):
        col_skin = np.where(skin_mask[fy0:brow_y1, rx] > 0)[0]
        if len(col_skin) < 4:
            continue
        top_s = fy0 + int(col_skin.min())
        bot_s = fy0 + int(col_skin.max())
        if bot_s - top_s < 6:
            continue
        # Any dark ink/brow stroke strictly between top_s and bot_s in this column is an eyebrow!
        span_dark = (skin_mask[top_s:bot_s, rx] == 0) & (head_luma[top_s:bot_s, rx] < 155)
        brow_mask[top_s:bot_s, rx] = np.where(span_dark, 255, 0).astype(np.uint8)
    if int(brow_mask.sum()) > 0:
        brow_mask = cv2.dilate(brow_mask, k3, iterations=1)
        # Keep cheek outer ink border untouched (inset cleanly from left/right cheek silhouette)
        brow_mask[:, :brow_x0] = 0
        brow_mask[:, brow_x1:] = 0
        blank_mask = cv2.bitwise_or(blank_mask, brow_mask)

    blanked_head = head_rgba.copy()
    blanked_head[blank_mask > 0, 0] = skin_rgb[0]
    blanked_head[blank_mask > 0, 1] = skin_rgb[1]
    blanked_head[blank_mask > 0, 2] = skin_rgb[2]

    face_meta = {
        "face_x": round(((fx0 + fx1) * 0.5) / w, 4),
        "face_y": round(((fy0 + fy1) * 0.5) / h, 4),
        "face_w": round(fw / w, 4),
        "face_h": round(fh / h, 4),
        "skin_color": _rgb_to_hex(skin_rgb),
        "eye_color": eye_hex,
        "ink_color": "#111018",
        "code_face": True,
        "blanked_px": int((blank_mask > 0).sum()),
    }
    return blanked_head, face_meta


def _trace_rgba_to_svg_inner(part_rgba: np.ndarray, filter_speckle: int = 8, color_precision: int = 6) -> str:
    """Trace an RGBA layer into crisp multi-color SVG `<path>` elements (vtracer primary, cv2 contour fallback)."""
    h, w = part_rgba.shape[:2]
    if int((part_rgba[:, :, 3] > 127).sum()) < 24:
        return ""

    if vtracer is not None:
        cfg = vtracer.Config(
            clustering="color-cluster",
            hierarchical="stacked",
            mode="spline",
            filter_speckle=filter_speckle,
            color_precision=color_precision,
            layer_difference=18,
            corner_threshold=55,
            length_threshold=3.5,
            splice_threshold=45,
            path_precision=2,
            optimize=1,
        )
        raw_svg = vtracer.convert_pixels(part_rgba.tobytes(), w, h, cfg)
        # Extract inner <path .../> tags cleanly (vtracer skips transparent alpha=0 pixels automatically!)
        paths = re.findall(r"<path\b[^>]*/>", raw_svg)
        return "\n".join(f"    {p}" for p in paths)

    # Pure-OpenCV multi-color contour fallback when vtracer is unavailable
    fg = part_rgba[:, :, 3] > 127
    pts_rgb = part_rgba[:, :, :3][fg].astype(np.float32)
    k = min(10, max(2, len(pts_rgb) // 200))
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 16, 1.0)
    _, labels, centers = cv2.kmeans(pts_rgb, k, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    quant = np.full((h, w), -1, dtype=np.int32)
    quant[fg] = labels.flatten()
    out_paths: list[str] = []
    # Sort brightest fills first, darkest ink outlines last so outlines sit cleanly on top
    order = sorted(range(k), key=lambda idx: float(centers[idx].mean()), reverse=True)
    for idx in order:
        col = centers[idx].astype(int)
        hex_col = f"#{col[0]:02x}{col[1]:02x}{col[2]:02x}"
        mask = (quant == idx).astype(np.uint8) * 255
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for cnt in contours:
            if cv2.contourArea(cnt) < 12:
                continue
            eps = 0.004 * cv2.arcLength(cnt, True)
            approx = cv2.approxPolyDP(cnt, eps, True).reshape(-1, 2)
            if len(approx) < 3:
                continue
            d = "M " + " L ".join(f"{int(px)} {int(py)}" for px, py in approx) + " Z"
            out_paths.append(f'    <path d="{d}" fill="{hex_col}"/>')
    return "\n".join(out_paths)


def _write_debug_sheet(
    out_png: Path,
    canvas: np.ndarray,
    parts: dict[str, np.ndarray],
    pivots: dict[str, tuple[float, float]],
    face_meta: dict[str, Any] | None = None,
) -> None:
    """Save a visual segmentation & pivot verification strip (base/blanked head + colored part masks + joint dots)."""
    h, w = canvas.shape[:2]
    vis = np.full((h, w * 2, 3), 245, dtype=np.uint8)
    # Left panel: composed character using blanked head when code-face is active + pivot markers
    comp = canvas.copy()
    if face_meta and face_meta.get("code_face") and "head" in parts:
        hm = parts["head"][:, :, 3] > 127
        comp[hm, :3] = parts["head"][hm, :3]
    alpha = (comp[:, :, 3:4].astype(np.float32) / 255.0)
    left = (comp[:, :, :3].astype(np.float32) * alpha + 245.0 * (1.0 - alpha)).astype(np.uint8)
    vis[:, :w] = left

    # Draw green code-face calibration box if detected
    if face_meta and face_meta.get("code_face"):
        fx0 = int(round((face_meta["face_x"] - face_meta["face_w"] * 0.5) * w))
        fy0 = int(round((face_meta["face_y"] - face_meta["face_h"] * 0.5) * h))
        fx1 = int(round((face_meta["face_x"] + face_meta["face_w"] * 0.5) * w))
        fy1 = int(round((face_meta["face_y"] + face_meta["face_h"] * 0.5) * h))
        cv2.rectangle(vis, (fx0, fy0), (fx1, fy1), (35, 200, 90), 2)
        cv2.putText(vis, "CODE_FACE", (fx0, max(16, fy0 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (20, 150, 60), 1, cv2.LINE_AA)

    # Right panel: color-coded segmented parts
    palette = {
        "leg_R": (80, 120, 220),
        "leg_L": (110, 160, 240),
        "torso": (60, 185, 130),
        "arm_R": (235, 135, 65),
        "arm_L": (240, 180, 55),
        "head": (215, 75, 155),
    }
    right = np.full((h, w, 3), 240, dtype=np.uint8)
    for pid, col in palette.items():
        if pid in parts:
            m = parts[pid][:, :, 3] > 127
            right[m] = col
    vis[:, w:] = right

    # Draw joint pivot markers on both panels
    for name, (px, py) in pivots.items():
        ix, iy = int(round(px * w)), int(round(py * h))
        for offset_x in (0, w):
            cv2.circle(vis, (offset_x + ix, iy), 7, (20, 20, 20), -1)
            cv2.circle(vis, (offset_x + ix, iy), 4, (255, 255, 0), -1)
        cv2.putText(vis, name, (w + ix + 8, iy + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (15, 15, 15), 1, cv2.LINE_AA)

    out_png.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(vis).save(out_png)


def forge_puppet_svg(
    input_path: Path,
    out_svg: Path,
    *,
    expr_images: dict[str, Path] | None = None,
    code_face: bool | None = None,
    bg_thresh: int = 24,
    filter_speckle: int = 8,
    color_precision: int = 6,
    debug_png: Path | None = None,
) -> dict[str, Any]:
    base_rgba = _extract_foreground_rgba(input_path, bg_thresh=bg_thresh)
    canvas, bbox = _normalize_to_canvas(base_rgba, CANVAS_W, CANVAS_H)
    parts, pivots = _segment_body_parts(canvas, bbox)
    head_mask = (parts["head"][:, :, 3] > 127).astype(np.uint8) * 255

    # Default to code-driven procedural face when no external expression images are provided!
    use_code_face = (not expr_images) if code_face is None else bool(code_face)
    face_meta: dict[str, Any] = {}
    if use_code_face:
        head_px = (int(round(pivots["head"][0] * CANVAS_W)), int(round(pivots["head"][1] * CANVAS_H)))
        blanked_head, face_meta = _detect_and_blank_face(parts["head"], head_px)
        if face_meta.get("code_face"):
            parts["head"] = blanked_head

    # Extract optional expression head layers aligned cleanly to the exact same normalized bbox!
    expr_parts: dict[str, np.ndarray] = {}
    if expr_images:
        for expr_name, epath in expr_images.items():
            if not epath or not epath.is_file():
                continue
            e_rgba = _extract_foreground_rgba(epath, bg_thresh=bg_thresh)
            e_canvas, _ = _normalize_to_canvas(e_rgba, CANVAS_W, CANVAS_H)
            # Expand head mask generously (~28px) to capture eye flames / aura wisps / open jaw cleanly!
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29))
            head_expanded = cv2.dilate(head_mask, k, iterations=2)
            # Keep collar cut clean below neck so torso doesn't bleed into expression head layer
            neck_px_y = int(round(pivots["head"][1] * CANVAS_H)) + 26
            head_expanded[min(CANVAS_H, neck_px_y) :, :] = 0
            e_head = e_canvas.copy()
            e_head[:, :, 3] = np.where(head_expanded > 0, e_canvas[:, :, 3], 0).astype(np.uint8)
            expr_parts[f"face_{expr_name}"] = e_head

    if debug_png is not None:
        _write_debug_sheet(debug_png, canvas, parts, pivots, face_meta=face_meta)

    svg_groups: list[str] = []
    emitted_layers: list[str] = []
    for layer_id in ("leg_R", "leg_L", "torso", "arm_R", "arm_L", "head"):
        inner = _trace_rgba_to_svg_inner(parts[layer_id], filter_speckle=filter_speckle, color_precision=color_precision)
        px, py = pivots[layer_id]
        extra = ""
        if layer_id == "arm_R":
            hx, hy = pivots["hand_R"]
            extra = f' data-hand-x="{hx:.4f}" data-hand-y="{hy:.4f}"'
        elif layer_id == "arm_L":
            hx, hy = pivots["hand_L"]
            extra = f' data-hand-x="{hx:.4f}" data-hand-y="{hy:.4f}"'
        elif layer_id == "head" and face_meta.get("code_face"):
            extra = (
                f' data-code-face="1"'
                f' data-face-x="{face_meta["face_x"]:.4f}"'
                f' data-face-y="{face_meta["face_y"]:.4f}"'
                f' data-face-w="{face_meta["face_w"]:.4f}"'
                f' data-face-h="{face_meta["face_h"]:.4f}"'
                f' data-skin-color="{face_meta["skin_color"]}"'
                f' data-eye-color="{face_meta["eye_color"]}"'
                f' data-ink-color="{face_meta["ink_color"]}"'
            )
        svg_groups.append(
            f'  <g id="{layer_id}" data-pivot-x="{px:.4f}" data-pivot-y="{py:.4f}"{extra}>\n{inner}\n  </g>'
        )
        emitted_layers.append(layer_id)

    hx, hy = pivots["head"]
    for expr_id, e_rgba in expr_parts.items():
        inner = _trace_rgba_to_svg_inner(e_rgba, filter_speckle=filter_speckle, color_precision=color_precision)
        svg_groups.append(
            f'  <g id="{expr_id}" data-full-head="1" data-pivot-x="{hx:.4f}" data-pivot-y="{hy:.4f}">\n{inner}\n  </g>'
        )
        emitted_layers.append(expr_id)

    svg_doc = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {CANVAS_W} {CANVAS_H}" '
        f'width="{CANVAS_W}" height="{CANVAS_H}">\n'
        + "\n".join(svg_groups)
        + "\n</svg>\n"
    )
    out_svg.parent.mkdir(parents=True, exist_ok=True)
    out_svg.write_text(svg_doc, encoding="utf-8")

    return {
        "status": "ok",
        "input": str(input_path),
        "out_svg": str(out_svg),
        "tracer": "vtracer" if vtracer is not None else "cv2-kmeans-fallback",
        "viewBox": [0, 0, CANVAS_W, CANVAS_H],
        "layers": emitted_layers,
        "pivots": {k: [round(v[0], 4), round(v[1], 4)] for k, v in pivots.items()},
        "face_meta": face_meta,
        "svg_bytes": out_svg.stat().st_size,
        "debug_png": str(debug_png) if debug_png else None,
    }


def main() -> None:
    p = argparse.ArgumentParser(description="Convert 2D bold-ink A-pose character image(s) into a Voidmetric layered SVG puppet")
    p.add_argument("--input", required=True, help="Base A-pose character PNG/JPG on flat white/solid background")
    p.add_argument("--out-svg", required=True, help="Destination layered .svg path")
    p.add_argument("--expr-shock", default="", help="Optional aligned shock expression PNG/JPG")
    p.add_argument("--expr-intense", default="", help="Optional aligned intense/awakened expression PNG/JPG")
    p.add_argument("--expr-smirk", default="", help="Optional aligned smirk expression PNG/JPG")
    p.add_argument("--expr-wince", default="", help="Optional aligned wince/pain expression PNG/JPG")
    p.add_argument("--expr-shout", default="", help="Optional aligned shout expression PNG/JPG")
    p.add_argument("--keep-baked-face", action="store_true", help="Keep static drawn eyes/mouth on head instead of auto-blanking for live code-driven Canvas2D expressions")
    p.add_argument("--bg-thresh", type=int, default=24, help="Border flood-fill background tolerance (default 24)")
    p.add_argument("--filter-speckle", type=int, default=8, help="vtracer speckle filter size (default 8)")
    p.add_argument("--color-precision", type=int, default=6, help="vtracer color precision bits (default 6)")
    p.add_argument("--debug-png", default="", help="Optional debug segmentation + joint pivot PNG preview")
    p.add_argument("--output", default="", help="Optional JSON report output path")
    args = p.parse_args()

    expr_map: dict[str, Path] = {}
    for ename, attr in (
        ("shock", "expr_shock"),
        ("intense", "expr_intense"),
        ("smirk", "expr_smirk"),
        ("wince", "expr_wince"),
        ("shout", "expr_shout"),
    ):
        val = str(getattr(args, attr) or "").strip()
        if val:
            expr_map[ename] = Path(val).resolve()

    report = forge_puppet_svg(
        Path(args.input).resolve(),
        Path(args.out_svg).resolve(),
        expr_images=expr_map,
        code_face=False if args.keep_baked_face else (True if not expr_map else False),
        bg_thresh=args.bg_thresh,
        filter_speckle=args.filter_speckle,
        color_precision=args.color_precision,
        debug_png=Path(args.debug_png).resolve() if args.debug_png else None,
    )
    if args.output:
        out_j = Path(args.output).resolve()
        out_j.parent.mkdir(parents=True, exist_ok=True)
        out_j.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"FORGED_PUPPET_SVG={report['out_svg']} layers={len(report['layers'])} tracer={report['tracer']} bytes={report['svg_bytes']}")


if __name__ == "__main__":
    main()
