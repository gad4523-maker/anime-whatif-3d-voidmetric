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

    # 1b. Auto-detect a lower-body cape (`cloak_back`) hanging behind the torso & legs (e.g. Saitama, Piccolo, Asta)!
    cape_rgba: np.ndarray | None = None
    body_fg = fg.copy()
    cape_probe_y0 = y0 + int(ch * 0.65)
    cape_probe_y1 = y0 + int(ch * 0.78)
    ankle_y0 = y0 + int(ch * 0.84)
    ankle_y1 = y0 + int(ch * 0.94)
    ank_ys, ank_xs = np.where(fg[ankle_y0:ankle_y1, :] > 0)
    if len(ank_xs) >= 40:
        ank_lx = int(np.percentile(ank_xs, 5))
        ank_rx = int(np.percentile(ank_xs, 95))
        mid_col = fg[cape_probe_y0:cape_probe_y1, max(0, cx - 6) : min(w, cx + 6)]
        if float(mid_col.mean()) > 0.75:
            mid_rgb = canvas[cape_probe_y0:cape_probe_y1, max(0, cx - 5) : min(w, cx + 5), :3].reshape(-1, 3)
            mid_non_ink = mid_rgb[np.max(mid_rgb, axis=1) > 40]
            if len(mid_non_ink) >= 20:
                cape_rgb = np.median(mid_non_ink, axis=0).astype(np.uint8)
                rgb_all = canvas[:, :, :3].astype(np.float32)
                cape_dist = np.linalg.norm(rgb_all - cape_rgb.astype(np.float32)[None, None, :], axis=2)
                cape_col_m = (fg > 0) & (cape_dist <= 28.0)
                flank_l = int(cape_col_m[cape_probe_y0:cape_probe_y1, max(x0, ank_lx - 75) : max(x0, ank_lx - 8)].sum())
                flank_r = int(cape_col_m[cape_probe_y0:cape_probe_y1, min(x1, ank_rx + 8) : min(x1, ank_rx + 75)].sum())
                if flank_l > 80 and flank_r > 80:
                    # Confirmed cape behind torso & legs! Start cape extraction below the shoulder clasps
                    cape_y_start = y_neck + int(ch * 0.11)
                    cape_wings = np.zeros((h, w), dtype=np.uint8)
                    cape_wings[cape_y_start:, :] = np.where(cape_col_m[cape_y_start:, :], 255, 0).astype(np.uint8)
                    # Morphological OPEN kills 1-2px anti-aliased gray edge fringes on arms/boots while keeping solid cape panels 100% intact!
                    k7 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
                    cape_wings = cv2.morphologyEx(cape_wings, cv2.MORPH_OPEN, k7)
                    k23 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23))
                    cape_with_ink = cv2.bitwise_and(cv2.dilate(cape_wings, k23, iterations=1), fg * 255)
                    cape_rgba = np.zeros_like(canvas)
                    cys_all = np.where(cape_wings.sum(axis=1) > 0)[0]
                    if len(cys_all) >= 12:
                        cy_top, cy_bot = int(cys_all.min()), int(cys_all.max())
                        # Measure clean outer left/right cape silhouette along the lower cape body (avoiding armpit notches!)
                        lx_pts: list[tuple[int, int]] = []
                        rx_pts: list[tuple[int, int]] = []
                        for ry in range(cy_top, cy_bot + 1):
                            rxs = np.where(cape_wings[ry, :] > 0)[0]
                            if len(rxs) < 6:
                                continue
                            lx_pts.append((ry, int(rxs.min())))
                            rx_pts.append((ry, int(rxs.max())))
                        if len(lx_pts) >= 10:
                            # Fit smooth linear cape drape sides from upper mid-cape down to bottom hem
                            # and taper cleanly behind the upper shoulders (no boxy armpit ears, zero leg notches!)
                            y_arr_l = np.array([p[0] for p in lx_pts], dtype=np.float32)
                            x_arr_l = np.array([p[1] for p in lx_pts], dtype=np.float32)
                            y_arr_r = np.array([p[0] for p in rx_pts], dtype=np.float32)
                            x_arr_r = np.array([p[1] for p in rx_pts], dtype=np.float32)
                            # Use robust middle-to-lower 70% of cape rows to fit straight/draped cape edges cleanly
                            y_fit_lo = cy_top + int((cy_bot - cy_top) * 0.20)
                            y_fit_hi = cy_bot - 6
                            ml = (y_arr_l >= y_fit_lo) & (y_arr_l <= y_fit_hi)
                            mr = (y_arr_r >= y_fit_lo) & (y_arr_r <= y_fit_hi)
                            if int(ml.sum()) >= 6 and int(mr.sum()) >= 6:
                                sl_l, ic_l = np.polyfit(y_arr_l[ml], x_arr_l[ml], 1)
                                sl_r, ic_r = np.polyfit(y_arr_r[mr], x_arr_r[mr], 1)
                                y_sh_taper = max(y_neck + 18, cy_top - 22)
                                top_lx = int(np.clip(sl_l * y_sh_taper + ic_l + 14, x0, cx - 20))
                                top_rx = int(np.clip(sl_r * y_sh_taper + ic_r - 14, cx + 20, x1))
                                bot_lx = int(np.clip(sl_l * cy_bot + ic_l - 2, x0, cx - 20))
                                bot_rx = int(np.clip(sl_r * cy_bot + ic_r + 2, cx + 20, x1))
                                poly = np.array(
                                    [
                                        [top_lx, y_sh_taper],
                                        [top_rx, y_sh_taper],
                                        [bot_rx, cy_bot],
                                        [bot_lx, cy_bot],
                                    ],
                                    dtype=np.int32,
                                )
                                cape_fill_m = np.zeros((h, w), dtype=np.uint8)
                                cv2.fillPoly(cape_fill_m, [poly], 255)
                                cape_rgba[cape_fill_m > 0, :3] = cape_rgb
                                cape_rgba[cape_fill_m > 0, 3] = 255
                                # Crisp, uniform 6px anime black outline along left, bottom, and right cape edges!
                                cv2.polylines(
                                    cape_rgba,
                                    [poly],
                                    isClosed=True,
                                    color=(18, 16, 26, 255),
                                    thickness=6,
                                    lineType=cv2.LINE_AA,
                                )
                        cape_luma = 0.299 * canvas[:, :, 0] + 0.587 * canvas[:, :, 1] + 0.114 * canvas[:, :, 2]

                        # Strip cape wings + cape outer/bottom ink from `body_fg` while keeping torso/legs/arms intact!
                        body_non_cape_fill = (fg > 0) & (~cape_col_m) & (cape_luma >= 65)
                        near_body_fill = cv2.dilate(
                            body_non_cape_fill.astype(np.uint8) * 255,
                            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)),
                            iterations=1,
                        )
                        cape_outer_only = np.zeros((h, w), dtype=np.uint8)
                        cape_outer_only[cape_y_start:, :] = np.where(
                            (cape_wings[cape_y_start:, :] > 0)
                            | ((cape_with_ink[cape_y_start:, :] > 0) & (cape_luma[cape_y_start:, :] < 65) & (near_body_fill[cape_y_start:, :] == 0)),
                            255,
                            0,
                        ).astype(np.uint8)
                        body_fg[cape_outer_only > 0] = 0
                        # Keep main connected foreground body components (drop tiny detached cape hem specks)
                        n_bf, bf_lbls, bf_stats, _ = cv2.connectedComponentsWithStats(body_fg, connectivity=8)
                        if n_bf > 1:
                            keep_bf = np.zeros_like(body_fg)
                            for bl in range(1, n_bf):
                                if bf_stats[bl, cv2.CC_STAT_AREA] >= 500:
                                    keep_bf[bf_lbls == bl] = 1
                            body_fg = keep_bf

    # 2. Detect Crotch / Hip Split Y (highest row in 44%..78% where a persistent central gap splits 2 legs!)
    hy_lo = max(y_neck + int(ch * 0.18), y0 + int(ch * 0.44))
    hy_hi = y0 + int(ch * 0.78)
    y_crotch = y0 + int(ch * 0.56)
    for ry in range(hy_lo, min(h - 8, hy_hi)):
        band = body_fg[ry, max(0, cx - 14) : min(w, cx + 14)]
        if int(band.min()) == 0:
            left_has = int(body_fg[ry, x0 : cx - 2].sum()) > 10
            right_has = int(body_fg[ry, cx + 2 : x1].sum()) > 10
            if left_has and right_has:
                persists = all(
                    int(body_fg[ry + dy, max(0, cx - 14) : min(w, cx + 14)].min()) == 0
                    for dy in range(1, 7)
                )
                if persists:
                    y_crotch = ry
                    break
    y_hip = max(y_neck + int(ch * 0.15), y_crotch - int(ch * 0.032))

    # 3. Detect Armpit Valleys (first persistent gap separating central torso from each arm below y_neck!)
    ay_lo = max(y_neck + int(ch * 0.045), y0 + int(ch * 0.25))
    ay_hi = min(y_crotch - 2, y0 + int(ch * 0.64))
    armpit_l: tuple[int, int] | None = None
    armpit_r: tuple[int, int] | None = None

    def _find_side_gap(row_y: int, step: int, limit_x: int) -> tuple[int, int] | None:
        row = body_fg[row_y, :]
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
                if all(_find_side_gap(ry + dy, -1, x0) is not None for dy in range(1, 6)):
                    armpit_r = (res_r[0], ry)
        if armpit_l is None:
            res_l = _find_side_gap(ry, 1, x1)
            if res_l is not None:
                if all(_find_side_gap(ry + dy, 1, x1) is not None for dy in range(1, 6)):
                    armpit_l = (res_l[0], ry)
        if armpit_l is not None and armpit_r is not None:
            break

    torso_half_est = max(46, int(ch * 0.095))
    if armpit_r is None:
        armpit_r = (cx - torso_half_est, y_neck + int(ch * 0.10))
    if armpit_l is None:
        armpit_l = (cx + torso_half_est, y_neck + int(ch * 0.10))

    # 4. Walk straight UP from each armpit column to find the exact top surface of each shoulder!
    def _find_shoulder_top(ax: int, ay: int) -> int:
        sy = ay
        while sy > y_neck + 2 and body_fg[sy - 1, ax] > 0:
            sy -= 1
        if sy >= ay - 4:
            probe_x = ax + (8 if ax < cx else -8)
            probe_x = max(x0, min(x1 - 1, probe_x))
            sy = ay
            while sy > y_neck + 2 and body_fg[sy - 1, probe_x] > 0:
                sy -= 1
        return max(y_neck + 2, sy)

    y_sh_top_r = _find_shoulder_top(armpit_r[0], armpit_r[1])
    y_sh_top_l = _find_shoulder_top(armpit_l[0], armpit_l[1])
    y_sh_top = min(y_sh_top_r, y_sh_top_l)

    # Exact outer vertical torso walls just below each armpit (eliminates frozen sleeve nubs on torso!)
    def _find_torso_wall(ax: int, ay: int, step_inward: int) -> int:
        ry = min(y_hip - 4, ay + 12)
        rx = ax
        while 0 <= rx < w and body_fg[ry, rx] == 0:
            rx += step_inward
        return rx

    torso_wall_r = _find_torso_wall(armpit_r[0], armpit_r[1], +1)
    torso_wall_l = _find_torso_wall(armpit_l[0], armpit_l[1], -1)

    # 5. Barrier-Cut Connected-Component Segmentation!
    #    Run vertical torso-wall barriers all the way to h-1 so arms can NEVER topologically merge with torso/legs!
    fg_cut = (body_fg * 255).copy()
    cv2.line(fg_cut, (0, y_neck), (w - 1, y_neck), 0, thickness=5)
    cv2.line(fg_cut, (torso_wall_r, max(0, y_neck)), (torso_wall_r, h - 1), 0, thickness=5)
    cv2.line(fg_cut, (torso_wall_l, max(0, y_neck)), (torso_wall_l, h - 1), 0, thickness=5)

    n_cc, cc_labels, cc_stats, _ = cv2.connectedComponentsWithStats(fg_cut, connectivity=4)

    def _pick_arm_component(armpit_pt: tuple[int, int], wall_x: int, step: int) -> np.ndarray:
        """Find the LARGEST connected arm component strictly OUTSIDE the torso wall (never tiny shoulder flaps!)."""
        ax, ay = armpit_pt
        chest_lbl = int(cc_labels[min(h - 1, (y_neck + y_hip) // 2), cx])
        best_lbl = 0
        best_area = 200
        for dy in (12, 28, 52, 85, 125, 4):
            ry = max(y_sh_top, min(h - 1, ay + dy))
            for dx in range(4, int(ch * 0.34)):
                rx = ax + step * dx
                if rx < 0 or rx >= w:
                    break
                if (step < 0 and rx >= wall_x - 2) or (step > 0 and rx <= wall_x + 2):
                    continue
                lbl = int(cc_labels[ry, rx])
                if lbl > 0 and lbl != chest_lbl:
                    area = int(cc_stats[lbl, cv2.CC_STAT_AREA])
                    if area > best_area:
                        best_area = area
                        best_lbl = lbl
        out_mask = np.zeros((h, w), dtype=np.uint8)
        if best_lbl > 0:
            out_mask[cc_labels == best_lbl] = 255
            if step < 0:
                out_mask[:, max(0, wall_x) :] = 0
            else:
                out_mask[:, : min(w, wall_x + 1)] = 0
            # Drop any thin 2-4px trailing cape-border whiskers attached to the arm via morphological open!
            if cape_rgba is not None:
                opened = cv2.morphologyEx(out_mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
                no_c, o_lbls, o_stats, _ = cv2.connectedComponentsWithStats(opened, connectivity=8)
                if no_c > 1:
                    main_o = 1 + int(np.argmax(o_stats[1:, cv2.CC_STAT_AREA]))
                    main_dil = cv2.dilate((o_lbls == main_o).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
                    out_mask = cv2.bitwise_and(out_mask, main_dil)
        return out_mask

    arm_r_mask = _pick_arm_component(armpit_r, torso_wall_r, -1)
    arm_l_mask = _pick_arm_component(armpit_l, torso_wall_l, +1)

    # Measure true perpendicular upper-arm radius & upper-arm center for seamless ball-joint shoulder capsules!
    def _measure_upper_arm(mask: np.ndarray, armpit_pt: tuple[int, int], default_cx: int) -> tuple[int, tuple[int, int]]:
        ay = armpit_pt[1]
        ry = min(h - 1, ay + 20)
        xs_row = np.where(mask[ry, :] > 0)[0]
        if len(xs_row) < 6:
            return max(14, int(ch * 0.020)), (default_cx, ry)
        raw_w = int(xs_row.max() - xs_row.min() + 1)
        # Estimate arm slant to convert horizontal slice width -> perpendicular tube radius
        ry2 = min(h - 1, ay + 55)
        xs_row2 = np.where(mask[ry2, :] > 0)[0]
        cos_a = 0.88
        if len(xs_row2) >= 6:
            dx = float(xs_row2.mean() - xs_row.mean())
            dy = float(ry2 - ry)
            cos_a = max(0.55, min(1.0, dy / max(1.0, float(np.hypot(dx, dy)))))
        arm_rad = max(12, min(int(ch * 0.036), int(round(raw_w * cos_a * 0.50))))
        return arm_rad, (int(round(float(xs_row.mean()))), ry)

    arm_rad_r, upper_r = _measure_upper_arm(arm_r_mask, armpit_r, armpit_r[0] - 24)
    arm_rad_l, upper_l = _measure_upper_arm(arm_l_mask, armpit_l, armpit_l[0] + 24)
    arm_rad = int(round((arm_rad_r + arm_rad_l) * 0.5))

    # Shoulder ball-joint pivot sits tucked slightly INSIDE the torso wall so rotating arms (0..180 deg)
    # stay 100% seamlessly connected behind the crisp torso border with ZERO gaps or flat slices!
    sh_r_x = int(torso_wall_r + max(6, int(arm_rad * 0.55)))
    sh_l_x = int(torso_wall_l - max(6, int(arm_rad * 0.55)))
    sh_y = int(y_sh_top + max(14, int(arm_rad * 1.15)))

    # Central torso component seeded at chest center (cx, midpoint between neck and hip)
    torso_mask = np.zeros((h, w), dtype=np.uint8)
    chest_y = max(y_neck + 6, min(y_hip - 6, (y_neck + y_hip) // 2))
    torso_lbl = int(cc_labels[chest_y, cx])
    if torso_lbl > 0:
        torso_mask[cc_labels == torso_lbl] = 255
    else:
        torso_mask[y_neck : y_crotch + 8, torso_wall_r : torso_wall_l + 1] = (
            fg[y_neck : y_crotch + 8, torso_wall_r : torso_wall_l + 1] * 255
        )
    # Trim torso cleanly at the jacket/waist hem (`y_hip + 4`) so rotating legs swing freely from under the hem
    # with ZERO frozen pelvis rectangle sticking out below the jacket!
    torso_mask[: max(0, y_neck - 4), :] = 0
    torso_mask[min(h, y_hip + 4) :, :] = 0
    torso_mask[:, : max(0, torso_wall_r)] = 0
    torso_mask[:, min(w, torso_wall_l + 1) :] = 0
    torso_mask = cv2.bitwise_and(torso_mask, cv2.bitwise_not(arm_r_mask))
    torso_mask = cv2.bitwise_and(torso_mask, cv2.bitwise_not(arm_l_mask))
    torso_mask = cv2.bitwise_and(torso_mask, fg * 255)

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
    legs_fg[y_hip:, :] = body_fg[y_hip:, :] * 255
    # Strictly exclude entire arm_R and arm_L (including hanging hands!) from legs!
    legs_fg = cv2.bitwise_and(legs_fg, cv2.bitwise_not(arm_r_mask))
    legs_fg = cv2.bitwise_and(legs_fg, cv2.bitwise_not(arm_l_mask))
    # Also clamp legs_fg strictly inside outer torso/boot bounds when cape was detected so no stray cape border leaks in!
    if cape_rgba is not None:
        legs_fg[:, : max(0, torso_wall_r - 12)] = 0
        legs_fg[:, min(w, torso_wall_l + 12) :] = 0
    leg_r_mask = np.where(xx < cx, legs_fg, 0).astype(np.uint8)
    leg_l_mask = np.where(xx >= cx, legs_fg, 0).astype(np.uint8)
    # Keep largest connected component per leg (and drop thin 4-6px horizontal cape-hem black outline whiskers!)
    for lm_ref in (leg_r_mask, leg_l_mask):
        if cape_rgba is not None:
            opened_l = cv2.morphologyEx(lm_ref, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
            no_l, ol_lbls, ol_stats, _ = cv2.connectedComponentsWithStats(opened_l, connectivity=8)
            if no_l > 1:
                main_ol = 1 + int(np.argmax(ol_stats[1:, cv2.CC_STAT_AREA]))
                main_ol_dil = cv2.dilate((ol_lbls == main_ol).astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
                lm_ref[:, :] = cv2.bitwise_and(lm_ref, main_ol_dil)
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

    # Seal torso upper-side corners & erase any leftover curved sleeve-cap D-arc inside the upper corners!
    ink_col = (18, 16, 26)
    t_rgba = parts["torso"]
    t_luma = (
        0.299 * t_rgba[:, :, 0].astype(np.float32)
        + 0.587 * t_rgba[:, :, 1].astype(np.float32)
        + 0.114 * t_rgba[:, :, 2].astype(np.float32)
    )
    t_chroma = (
        np.max(t_rgba[:, :, :3].astype(np.int16), axis=2)
        - np.min(t_rgba[:, :, :3].astype(np.int16), axis=2)
    )
    # Sample dominant torso jacket color strictly from the clean mid-chest band BELOW any white collar/clasps!
    chest_y0 = min(y_hip - 16, max(armpit_r[1], armpit_l[1]) + 4)
    chest_y1 = min(y_hip - 12, chest_y0 + max(32, int(ch * 0.12)))
    chest_x0 = min(torso_wall_l - 8, torso_wall_r + 10)
    chest_x1 = max(chest_x0 + 8, torso_wall_l - 10)
    chest_m = (torso_mask[chest_y0:chest_y1, chest_x0:chest_x1] > 127) & (
        t_luma[chest_y0:chest_y1, chest_x0:chest_x1] > 65
    )
    chest_rgb = t_rgba[chest_y0:chest_y1, chest_x0:chest_x1, :3][chest_m]
    jacket_rgb = np.array([242, 244, 248], dtype=np.uint8)
    if len(chest_rgb) >= 12:
        q_j = (chest_rgb // 16).astype(np.int32)
        ks_j = q_j[:, 0] * 256 + q_j[:, 1] * 16 + q_j[:, 2]
        uq_j, cnts_j = np.unique(ks_j, return_counts=True)
        bk_j = int(uq_j[int(np.argmax(cnts_j))])
        jacket_rgb = np.median(chest_rgb[ks_j == bk_j], axis=0).astype(np.uint8)

    for wx, ay_lim, is_left_wall in ((torso_wall_r, armpit_r[1], True), (torso_wall_l, armpit_l[1], False)):
        # 1) Erase curved sleeve-cap black D-arc strictly inside the outer shoulder-corner pocket!
        #    UNIVERSAL COLOR-CONTINUITY RULE: Only erase a dark stroke when the fabric immediately ABOVE and
        #    immediately BELOW the dark stroke share the SAME color (`dist < 46`), filling with that exact
        #    local fabric color! This erases Johnny's sleeve-cap D-arc cleanly (white above & white below)
        #    while 100% protecting Saitama's contrasting white-cape-collar-to-yellow-jumpsuit border!
        pocket_w = max(14, int(arm_rad * 1.45))
        px0 = max(0, wx + 4) if is_left_wall else max(0, wx - pocket_w)
        px1 = min(w, wx + pocket_w) if is_left_wall else min(w, wx - 4)
        arc_mask = np.zeros((h, w), dtype=np.uint8)
        fill_samples: list[np.ndarray] = []
        for rx in range(px0, px1):
            col_ys = np.where(torso_mask[y_neck : ay_lim + 12, rx] > 127)[0]
            if len(col_ys) < 10:
                continue
            top_ty = y_neck + int(col_ys.min())
            y_erase_lo = top_ty + 7
            y_erase_hi = min(h, ay_lim + 6)
            if y_erase_hi <= y_erase_lo:
                continue
            # Protect vertical inner suspender/strap lines extending continuously downward
            if int(((t_luma[ay_lim + 4 : min(h, ay_lim + 24), rx] < 95) & (t_chroma[ay_lim + 4 : min(h, ay_lim + 24), rx] < 30)).sum()) > 12:
                continue
            dark_arc = (
                (torso_mask[y_erase_lo:y_erase_hi, rx] > 127)
                & (t_luma[y_erase_lo:y_erase_hi, rx] < 105)
                & (t_chroma[y_erase_lo:y_erase_hi, rx] < 32)
            )
            dark_idxs = np.where(dark_arc)[0]
            if len(dark_idxs) == 0:
                continue
            # Compare fabric color directly above the dark stroke vs directly below it (skip contrasting collar borders!)
            y_d0 = y_erase_lo + int(dark_idxs.min())
            y_d1 = y_erase_lo + int(dark_idxs.max())
            ab_slice = t_rgba[max(top_ty + 2, y_d0 - 7) : max(top_ty + 3, y_d0 - 1), rx, :3]
            bl_slice = t_rgba[min(h - 1, y_d1 + 2) : min(h, y_d1 + 9), rx, :3]
            ab_ok = ab_slice[np.max(ab_slice, axis=1) > 110] if len(ab_slice) else ab_slice
            bl_ok = bl_slice[np.max(bl_slice, axis=1) > 110] if len(bl_slice) else bl_slice
            if len(bl_ok) == 0:
                continue
            bl_med = np.median(bl_ok.astype(np.float32), axis=0)
            if len(ab_ok) > 0:
                ab_med = np.median(ab_ok.astype(np.float32), axis=0)
                if float(np.linalg.norm(ab_med - bl_med)) > 46.0:
                    continue
            arc_mask[y_erase_lo:y_erase_hi, rx] = np.where(dark_arc, 255, 0).astype(np.uint8)
            fill_samples.append(bl_med)
        if int(arc_mask.sum()) > 0 and fill_samples:
            local_fill = np.median(np.stack(fill_samples, axis=0), axis=0).astype(np.uint8)
            k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
            arc_dil = cv2.dilate(arc_mask, k5, iterations=1)
            safe_erase = (arc_dil > 0) & (torso_mask > 127) & (t_chroma < 38)
            t_rgba[safe_erase, :3] = local_fill

        # 2) Stroke a clean, unbroken vertical black border along the torso wall from top corner down past armpit!
        x_probe = max(0, min(w - 1, wx + 4 if is_left_wall else wx - 4))
        ys_wall = np.where(torso_mask[y_neck : ay_lim + 16, x_probe] > 127)[0]
        if len(ys_wall) >= 4:
            wy0 = y_neck + int(ys_wall.min()) + 2
            wy1 = y_neck + int(ys_wall.max())
            x_in = wx + 2 if is_left_wall else wx - 2
            cv2.line(t_rgba, (x_in, wy0), (x_in, wy1), (*ink_col, 255), thickness=6)
    t_rgba[:, :, 3] = np.where(torso_mask > 127, t_rgba[:, :, 3], 0).astype(np.uint8)

    # Complete both arms with a seamless co-linear rounded ball-joint shoulder capsule tucked behind the torso!
    def _build_seamless_arm_capsule(
        arm_rgba: np.ndarray,
        arm_mask: np.ndarray,
        sh_pt_est: tuple[int, int],
        upper_pt: tuple[int, int],
        wall_x: int,
        is_viewer_left: bool,
    ) -> tuple[np.ndarray, tuple[int, int]]:
        # Sample dominant sleeve fill color strictly from the upper shoulder band (never bleeding into mid-arm cuff!)
        u_y0 = max(0, min(sh_pt_est[1], upper_pt[1]) - 6)
        u_y1 = min(h, upper_pt[1] + 4)
        u_x0 = max(0, min(sh_pt_est[0], upper_pt[0]) - arm_rad - 6)
        u_x1 = min(w, max(sh_pt_est[0], upper_pt[0]) + arm_rad + 6)
        sub_m = arm_mask[u_y0:u_y1, u_x0:u_x1] > 127
        sub_rgb = arm_rgba[u_y0:u_y1, u_x0:u_x1, :3][sub_m]
        sleeve_rgb = np.array([242, 244, 248], dtype=np.uint8)
        if len(sub_rgb) >= 12:
            sluma = 0.299 * sub_rgb[:, 0] + 0.587 * sub_rgb[:, 1] + 0.114 * sub_rgb[:, 2]
            bright = sub_rgb[sluma > 75]
            if len(bright) >= 8:
                q = (bright // 16).astype(np.int32)
                ks = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
                uq, cnts = np.unique(ks, return_counts=True)
                bk = int(uq[int(np.argmax(cnts))])
                sleeve_rgb = np.median(bright[ks == bk], axis=0).astype(np.uint8)

        # Measure real upper-arm axis from two clean cross-sections below armpit so capsule is 100% co-linear!
        ry1 = min(h - 1, upper_pt[1] + 4)
        ry2 = min(h - 1, upper_pt[1] + 46)
        xs1 = np.where(arm_mask[ry1, :] > 0)[0]
        xs2 = np.where(arm_mask[ry2, :] > 0)[0]
        p1 = (int(round(float(xs1.mean()))), ry1) if len(xs1) >= 6 else upper_pt
        p2 = (int(round(float(xs2.mean()))), ry2) if len(xs2) >= 6 else (upper_pt[0] + (-14 if is_viewer_left else 14), ry2)

        # Place shoulder pivot cleanly tucked INSIDE the torso shoulder corner so the rounded ball cap stays
        # 100% hidden behind the crisp torso wall at EVERY rotation angle (0..180 deg)!
        sh_colinear = (
            int(wall_x + max(10, int(arm_rad * 0.75))) if is_viewer_left else int(wall_x - max(10, int(arm_rad * 0.75))),
            int(y_sh_top + max(14, int(arm_rad * 1.15))),
        )
        # Measure exact perpendicular diameter at p1 so capsule ink edges join arm edges with ZERO step!
        dx_a = float(p1[0] - p2[0])
        dy_a = float(p1[1] - p2[1])
        len_a = max(1.0, float(np.hypot(dx_a, dy_a)))
        ux_a, uy_a = dx_a / len_a, dy_a / len_a
        raw_w1 = int(xs1.max() - xs1.min() + 1) if len(xs1) >= 6 else arm_rad * 2
        perp_d = max(16, int(round(raw_w1 * max(0.72, abs(uy_a)))))
        ink_thick = max(5, min(7, int(round(perp_d * 0.145))))
        inner_d = max(8, perp_d - ink_thick * 2)

        cap_layer = np.zeros_like(arm_rgba)
        cv2.line(cap_layer, sh_colinear, p1, (*ink_col, 255), thickness=perp_d, lineType=cv2.LINE_AA)
        cv2.line(
            cap_layer,
            sh_colinear,
            p1,
            (int(sleeve_rgb[0]), int(sleeve_rgb[1]), int(sleeve_rgb[2]), 255),
            thickness=inner_d,
            lineType=cv2.LINE_AA,
        )

        # Cleanly replace everything above the perpendicular cut plane at p1 with the smooth rounded capsule
        # so ZERO original shoulder-cut spike or diagonal step can ever poke out!
        clean_arm = arm_rgba.copy()
        proj_up = (xx.astype(np.float32) - p1[0]) * ux_a + (yy.astype(np.float32) - p1[1]) * uy_a
        clean_arm[proj_up > 2.0, 3] = 0

        # Composite untouched outer arm ON TOP of smooth capsule, then erase any dark seam inside the inner core!
        out = cap_layer.copy()
        a_mask = clean_arm[:, :, 3] > 127
        out[a_mask] = clean_arm[a_mask]
        core_mask = np.zeros((h, w), dtype=np.uint8)
        cv2.line(core_mask, sh_colinear, p1, 255, thickness=max(6, inner_d - 2))
        out_luma = 0.299 * out[:, :, 0] + 0.587 * out[:, :, 1] + 0.114 * out[:, :, 2]
        out_chroma = np.max(out[:, :, :3].astype(np.int16), axis=2) - np.min(out[:, :, :3].astype(np.int16), axis=2)
        stray_seam = (core_mask > 0) & (out_luma < 90) & (out_chroma < 32)
        out[stray_seam, :3] = sleeve_rgb
        return out, sh_colinear

    parts["arm_R"], sh_r_final = _build_seamless_arm_capsule(parts["arm_R"], arm_r_mask, (sh_r_x, sh_y), upper_r, torso_wall_r, True)
    parts["arm_L"], sh_l_final = _build_seamless_arm_capsule(parts["arm_L"], arm_l_mask, (sh_l_x, sh_y), upper_l, torso_wall_l, False)
    sh_r_x, sh_r_y = sh_r_final
    sh_l_x, sh_l_y = sh_l_final

    # Split each arm into separate articulated `arm_R`/`arm_L` (shoulder-to-wrist) + `hand_R`/`hand_L` (separate hand!)
    def _split_arm_and_hand(
        arm_rgba: np.ndarray,
        sh_pt: tuple[int, int],
        hand_tip: tuple[int, int],
    ) -> tuple[np.ndarray, np.ndarray, tuple[int, int]]:
        am = arm_rgba[:, :, 3] > 127
        ays, axs = np.where(am)
        if len(ays) < 40:
            return arm_rgba, np.zeros_like(arm_rgba), hand_tip

        # Project arm pixels along unit axis from shoulder -> hand tip
        vx = float(hand_tip[0] - sh_pt[0])
        vy = float(hand_tip[1] - sh_pt[1])
        vlen = max(1.0, float(np.hypot(vx, vy)))
        ux, uy = vx / vlen, vy / vlen
        projs = (axs.astype(np.float32) - sh_pt[0]) * ux + (ays.astype(np.float32) - sh_pt[1]) * uy
        p_min, p_max = float(projs.min()), float(projs.max())
        arm_len = max(1.0, p_max - p_min)

        # Detect exact wrist cut: look for warm skin/hand pixels in the final 17% of arm length, fallback to 12.5% tip
        tip_zone = projs >= (p_max - arm_len * 0.17)
        tip_rgb = arm_rgba[ays[tip_zone], axs[tip_zone], :3].astype(np.float32)
        tip_projs = projs[tip_zone]
        # Warm skin/peach hand detector (R > B + 18 and luma in 110..240)
        is_skin_tip = (tip_rgb[:, 0] > tip_rgb[:, 2] + 18) & (tip_rgb[:, 0] > 135) & (tip_rgb[:, 1] > 100)
        if int(is_skin_tip.sum()) >= 25:
            t_wrist = float(np.percentile(tip_projs[is_skin_tip], 3)) - 5.0
        else:
            t_wrist = p_max - arm_len * 0.125

        # Build full-canvas projection field for clean slicing
        proj_grid = (xx.astype(np.float32) - sh_pt[0]) * ux + (yy.astype(np.float32) - sh_pt[1]) * uy
        hand_m = am & (proj_grid >= t_wrist)
        # Keep slight 4px sleeve overlap behind wrist so rotating hand never cracks open!
        sleeve_m = am & (proj_grid <= (t_wrist + 4.0))

        hand_rgba = np.zeros_like(arm_rgba)
        hand_rgba[hand_m] = arm_rgba[hand_m]
        sleeve_rgba = np.zeros_like(arm_rgba)
        sleeve_rgba[sleeve_m] = arm_rgba[sleeve_m]

        # Compute exact wrist pivot center right along the cut line
        band = am & (np.abs(proj_grid - t_wrist) <= 4.0)
        bys, bxs = np.where(band)
        if len(bxs) >= 4:
            wrist_pt = (int(round(float(np.mean(bxs)))), int(round(float(np.mean(bys)))))
        else:
            wrist_pt = hand_tip
        return sleeve_rgba, hand_rgba, wrist_pt

    parts["arm_R"], parts["hand_R"], wrist_r_pt = _split_arm_and_hand(parts["arm_R"], (sh_r_x, sh_r_y), hand_r_pt)
    parts["arm_L"], parts["hand_L"], wrist_l_pt = _split_arm_and_hand(parts["arm_L"], (sh_l_x, sh_l_y), hand_l_pt)

    # Measure exact elbow & knee bend pivots on the UNBROKEN continuous `arm_R/L` and `leg_R/L` layers!
    # (NO rigid cuts at elbows or knees! `puppet2d_core.ts` bends each continuous limb mesh smoothly on GPU!)
    def _sample_limb_fill(rgba_img: np.ndarray, mask_bool: np.ndarray, default_rgb: tuple[int, int, int]) -> tuple[int, int, int]:
        pts = rgba_img[:, :, :3][mask_bool]
        if len(pts) < 10:
            return default_rgb
        non_ink = pts[np.max(pts, axis=1) > 32]
        if len(non_ink) < 8:
            non_ink = pts
        q = (non_ink // 16).astype(np.int32)
        ks = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
        uq, cnts = np.unique(ks, return_counts=True)
        bk = int(uq[int(np.argmax(cnts))])
        med = np.median(non_ink[ks == bk], axis=0).astype(int)
        return (int(med[0]), int(med[1]), int(med[2]))

    def _find_limb_mid_joint(
        limb_rgba: np.ndarray,
        root_pt: tuple[int, int],
        tip_pt: tuple[int, int],
        frac: float,
    ) -> tuple[int, int]:
        lm = limb_rgba[:, :, 3] > 127
        if int(lm.sum()) < 40:
            return (int(round(root_pt[0] * (1 - frac) + tip_pt[0] * frac)), int(round(root_pt[1] * (1 - frac) + tip_pt[1] * frac)))
        vx = float(tip_pt[0] - root_pt[0])
        vy = float(tip_pt[1] - root_pt[1])
        vlen = max(1.0, float(np.hypot(vx, vy)))
        ux, uy = vx / vlen, vy / vlen
        proj_grid = (xx.astype(np.float32) - root_pt[0]) * ux + (yy.astype(np.float32) - root_pt[1]) * uy
        projs = proj_grid[lm]
        p_lo = max(0.0, float(projs.min()))
        p_hi = float(projs.max())
        t_joint = p_lo + (p_hi - p_lo) * frac
        band = lm & (np.abs(proj_grid - t_joint) <= 5.0)
        bys, bxs = np.where(band)
        if len(bxs) >= 4:
            return int(round(float(np.mean(bxs)))), int(round(float(np.mean(bys))))
        return int(round(root_pt[0] + ux * t_joint)), int(round(root_pt[1] + uy * t_joint))

    elbow_r_pt = _find_limb_mid_joint(parts["arm_R"], (sh_r_x, sh_r_y), wrist_r_pt, 0.48)
    elbow_l_pt = _find_limb_mid_joint(parts["arm_L"], (sh_l_x, sh_l_y), wrist_l_pt, 0.48)

    def _leg_endpoints(leg_rgba: np.ndarray, default_x: int) -> tuple[tuple[int, int], tuple[int, int]]:
        lys, lxs = np.where(leg_rgba[:, :, 3] > 127)
        if len(lys) < 20:
            return (default_x, y_hip), (default_x, y1)
        top_y = int(lys.min())
        bot_y = int(lys.max())
        top_xs = lxs[lys <= top_y + 18]
        mid_xs = lxs[(lys >= (top_y + bot_y) // 2 - 20) & (lys <= (top_y + bot_y) // 2 + 20)]
        lx_top = int(round(float(np.mean(top_xs)))) if len(top_xs) else default_x
        lx_bot = int(round(float(np.mean(mid_xs)))) if len(mid_xs) else lx_top
        return (lx_top, max(y_hip, top_y)), (lx_bot, bot_y)

    hip_r_pt, foot_r_pt = _leg_endpoints(parts["leg_R"], cx - max(22, int(ch * 0.036)))
    hip_l_pt, foot_l_pt = _leg_endpoints(parts["leg_L"], cx + max(22, int(ch * 0.036)))
    knee_r_pt = _find_limb_mid_joint(parts["leg_R"], hip_r_pt, foot_r_pt, 0.46)
    knee_l_pt = _find_limb_mid_joint(parts["leg_L"], hip_l_pt, foot_l_pt, 0.46)

    # Extend both unbroken legs smoothly upward by ~18px behind the torso hem with shaft-centered rounded hip ball caps
    # composited strictly BEHIND the original thigh art so zero crotch notch or hip gap ever appears!
    for lk, hpt in (("leg_R", hip_r_pt), ("leg_L", hip_l_pt)):
        tr = parts[lk]
        tm = tr[:, :, 3] > 127
        ys_t, xs_t = np.where(tm)
        if len(xs_t) >= 20:
            row_mid = int(np.percentile(ys_t, 35))
            xs_m = xs_t[np.abs(ys_t - row_mid) <= 4]
            leg_rad = max(12, int(round((xs_m.max() - xs_m.min() + 1) * 0.50))) if len(xs_m) >= 4 else 18
            lx_shaft = int(round(float(np.mean(xs_m)))) if len(xs_m) >= 4 else hpt[0]
            upper_leg_m = tm & (yy <= row_mid + 20)
            pants_rgb = _sample_limb_fill(tr, upper_leg_m, (32, 42, 68))
            hip_cap = np.zeros_like(tr)
            p_top = (lx_shaft, max(0, y_hip - 16))
            p_mid = (lx_shaft, min(h - 1, y_crotch + 14))
            ink_lt = max(5, min(7, int(round(leg_rad * 0.28))))
            cv2.line(hip_cap, p_top, p_mid, (*ink_col, 255), thickness=leg_rad * 2, lineType=cv2.LINE_AA)
            cv2.line(hip_cap, p_top, p_mid, (*pants_rgb, 255), thickness=max(8, leg_rad * 2 - ink_lt * 2), lineType=cv2.LINE_AA)
            # Keep original thigh art untouched below y_hip + 4 and add a subtle inner-pelvis overlap (+10px
            # strictly above y_crotch - 2) so wide leg strides/crouches NEVER open a tiny V-gap at the crotch!
            if lk == "leg_R":
                hip_cap[y_crotch - 2 :, cx:] = 0
                hip_cap[: y_crotch - 2, min(w, cx + 10) :] = 0
                # Softly bridge pelvis behind belt with solid pants fill (no internal vertical ink seam)
                cv2.rectangle(hip_cap, (lx_shaft, max(0, y_hip - 12)), (min(w - 1, cx + 8), max(0, y_crotch - 3)), (*pants_rgb, 255), thickness=-1)
            else:
                hip_cap[y_crotch - 2 :, :cx] = 0
                hip_cap[: y_crotch - 2, : max(0, cx - 10)] = 0
                cv2.rectangle(hip_cap, (max(0, cx - 8), max(0, y_hip - 12)), (lx_shaft, max(0, y_crotch - 3)), (*pants_rgb, 255), thickness=-1)
            out_leg = hip_cap.copy()
            orig_keep = tm & (yy >= y_hip + 4)
            out_leg[orig_keep] = tr[orig_keep]
            parts[lk] = out_leg

    # Attach extracted cape (`cloak_back`) behind torso & legs when detected!
    if cape_rgba is not None and int((cape_rgba[:, :, 3] > 127).sum()) > 400:
        parts["cloak_back"] = cape_rgba

    pivots: dict[str, tuple[float, float]] = {
        "hips": (cx / w, y_hip / h),
        "torso": (cx / w, y_hip / h),
        "cloak_back": (cx / w, sh_y / h),
        "head": (cx / w, y_neck / h),
        "arm_R": (sh_r_x / w, sh_r_y / h),
        "arm_L": (sh_l_x / w, sh_l_y / h),
        "elbow_R": (elbow_r_pt[0] / w, elbow_r_pt[1] / h),
        "elbow_L": (elbow_l_pt[0] / w, elbow_l_pt[1] / h),
        "hand_R": (wrist_r_pt[0] / w, wrist_r_pt[1] / h),
        "hand_L": (wrist_l_pt[0] / w, wrist_l_pt[1] / h),
        "leg_R": (hip_r_pt[0] / w, y_hip / h),
        "leg_L": (hip_l_pt[0] / w, y_hip / h),
        "knee_R": (knee_r_pt[0] / w, knee_r_pt[1] / h),
        "knee_L": (knee_l_pt[0] / w, knee_l_pt[1] / h),
        "foot_R": (foot_r_pt[0] / w, foot_r_pt[1] / h),
        "foot_L": (foot_l_pt[0] / w, foot_l_pt[1] / h),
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

    # Detect bald/full-skin head (e.g. Saitama where skin fills >72% of head height!):
    # Protect shiny bald scalp highlights in the top 30% AND calibrate face box strictly to the lower 66% face zone!
    is_bald_head = (fh / max(1.0, float(hh))) > 0.72
    face_box_y0 = fy0 + int(fh * 0.30) if is_bald_head else fy0
    face_box_h = max(1, fy1 - face_box_y0)
    if is_bald_head:
        holes[:face_box_y0, :] = 0

    # Auto-sample iris/eye color from saturated pixels inside the upper 65% of the interior eye holes
    eye_hex = "#2d86d6"
    hole_upper = holes.copy()
    hole_upper[face_box_y0 + int(face_box_h * 0.65) :, :] = 0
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
    brow_y1 = min(fy1, face_box_y0 + int(face_box_h * 0.42))
    brow_x0 = fx0 + max(5, int(fw * 0.05))
    brow_x1 = fx1 - max(5, int(fw * 0.05))
    brow_mask = np.zeros((h, w), dtype=np.uint8)
    for rx in range(brow_x0, max(brow_x0, brow_x1)):
        col_skin = np.where(skin_mask[face_box_y0:brow_y1, rx] > 0)[0]
        if len(col_skin) < 4:
            continue
        top_s = face_box_y0 + int(col_skin.min())
        bot_s = face_box_y0 + int(col_skin.max())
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
        "face_y": round(((face_box_y0 + fy1) * 0.5) / h, 4),
        "face_w": round(fw / w, 4),
        "face_h": round(face_box_h / h, 4),
        "skin_color": _rgb_to_hex(skin_rgb),
        "eye_color": eye_hex,
        "ink_color": "#111018",
        "code_face": True,
        "is_bald_head": is_bald_head,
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

    # Right panel: color-coded segmented parts (unbroken GPU-bendable arms & legs + separate hands + optional cape!)
    palette = {
        "cloak_back": (175, 185, 200),
        "leg_R": (80, 120, 220),
        "leg_L": (110, 160, 240),
        "arm_R": (235, 135, 65),
        "arm_L": (240, 180, 55),
        "torso": (60, 185, 130),
        "hand_R": (230, 70, 95),
        "hand_L": (165, 95, 240),
        "head": (215, 75, 155),
    }
    right = np.full((h, w, 3), 240, dtype=np.uint8)
    for pid, col in palette.items():
        if pid in parts:
            m = parts[pid][:, :, 3] > 127
            right[m] = col
    vis[:, w:] = right

    # Draw joint pivot markers on both panels (including bendable elbow_R/L & knee_R/L!)
    skip_labels = {"torso", "cloak_back", "foot_R", "foot_L"}
    for name, (px, py) in pivots.items():
        if name in skip_labels:
            continue
        ix, iy = int(round(px * w)), int(round(py * h))
        for offset_x in (0, w):
            cv2.circle(vis, (offset_x + ix, iy), 6, (20, 20, 20), -1)
            cv2.circle(vis, (offset_x + ix, iy), 3, (255, 255, 0), -1)
        cv2.putText(vis, name, (w + ix + 8, iy + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (15, 15, 15), 1, cv2.LINE_AA)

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

    # Sample exact hand/glove fill colors for live procedural hand-pose swaps (`setHandPose`)!
    hand_colors: dict[str, str] = {}
    for hk in ("hand_R", "hand_L"):
        if hk in parts:
            hr = parts[hk]
            pts = hr[:, :, :3][hr[:, :, 3] > 127]
            if len(pts) >= 10:
                non_ink = pts[np.max(pts, axis=1) > 40]
                if len(non_ink) < 8:
                    non_ink = pts
                q_h = (non_ink // 16).astype(np.int32)
                ks_h = q_h[:, 0] * 256 + q_h[:, 1] * 16 + q_h[:, 2]
                uq_h, cnts_h = np.unique(ks_h, return_counts=True)
                bk_h = int(uq_h[int(np.argmax(cnts_h))])
                med_h = np.median(non_ink[ks_h == bk_h], axis=0).astype(int)
                hand_colors[hk] = f"#{int(med_h[0]):02x}{int(med_h[1]):02x}{int(med_h[2]):02x}"

    svg_groups: list[str] = []
    emitted_layers: list[str] = []
    layer_order = (
        "cloak_back",
        "leg_R", "leg_L",
        "arm_R", "arm_L",
        "torso", "hand_R", "hand_L", "head",
    )
    for layer_id in layer_order:
        if layer_id not in parts:
            continue
        inner = _trace_rgba_to_svg_inner(parts[layer_id], filter_speckle=filter_speckle, color_precision=color_precision)
        if not inner.strip():
            continue
        px, py = pivots[layer_id]
        extra = ""
        if layer_id == "arm_R":
            ex, ey = pivots["elbow_R"]
            hx, hy = pivots["hand_R"]
            extra = f' data-elbow-x="{ex:.4f}" data-elbow-y="{ey:.4f}" data-hand-x="{hx:.4f}" data-hand-y="{hy:.4f}"'
        elif layer_id == "arm_L":
            ex, ey = pivots["elbow_L"]
            hx, hy = pivots["hand_L"]
            extra = f' data-elbow-x="{ex:.4f}" data-elbow-y="{ey:.4f}" data-hand-x="{hx:.4f}" data-hand-y="{hy:.4f}"'
        elif layer_id == "leg_R":
            kx, ky = pivots["knee_R"]
            fx, fy = pivots["foot_R"]
            extra = f' data-knee-x="{kx:.4f}" data-knee-y="{ky:.4f}" data-foot-x="{fx:.4f}" data-foot-y="{fy:.4f}"'
        elif layer_id == "leg_L":
            kx, ky = pivots["knee_L"]
            fx, fy = pivots["foot_L"]
            extra = f' data-knee-x="{kx:.4f}" data-knee-y="{ky:.4f}" data-foot-x="{fx:.4f}" data-foot-y="{fy:.4f}"'
        elif layer_id in ("hand_R", "hand_L") and layer_id in hand_colors:
            extra = f' data-hand-color="{hand_colors[layer_id]}"'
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
