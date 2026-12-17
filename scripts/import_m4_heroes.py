#!/usr/bin/env python3
"""
Milestone 4 Hero MP4 -> 3D Transparent Horizontal Sprite Sheet Pipeline
----------------------------------------------------------------------
- Fetches all 36 MP4 clips (6 classes x 6 actions) from Google Drive `Game/m4_人物及特效/`
  into `assets_raw/m4_heroes/` if not already cached locally.
- Uniformly samples 6~10 frames per video clip using `ffmpeg` / `ffprobe`.
- Automatically detects 4-corner background color, runs border flood-fill + guarded enclosed
  hole removal + anti-halo background decontamination + 6-layer RGB edge bleeding +
  soft radial border feathering on full-frame VFX ultimates (so zero square edges or white halos
  appear in Three.js WebGL2 alphaToCoverage).
- Aligns every clip per class to exact Bottom-Center Foot Pivot ([0.5, 1.0]) at unified scale
  (idle cell height = 288px, all actions 256px~320px compatible) and packs horizontally into
  `public/assets/heroes/{classId}_{action}.png`, extracts `88x88` bust avatars, and generates
  `public/assets/heroes/heroes_manifest.json` + `/tmp/m4_heroes_qa.png`.
"""

from __future__ import annotations

import argparse
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import json
import math
from pathlib import Path
import subprocess
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

DEFAULT_GDRIVE_FOLDER_ID = "1Kz7dz0OMpQeWHlIGNdWOxLyl6OHB92gw"

CLASSES: list[tuple[str, str]] = [
    ("knight", "Knight"),
    ("mage", "Mage"),
    ("archer", "Archer"),
    ("assassin", "Assassin"),
    ("priest", "Priest"),
    ("ninja", "Ninja"),
]

# Action sampling specs (strictly 6~10 frames per MP4 clip)
ACTION_SPECS: dict[str, dict[str, Any]] = {
    "idle": {"frames": 8, "fps": 10.0, "loop": True, "span": (0.0, 1.0)},
    "move": {"frames": 8, "fps": 12.0, "loop": True, "span": (0.0, 1.0)},
    "attack": {"frames": 8, "fps": 15.0, "loop": False, "span": (0.02, 0.96)},
    "skill": {"frames": 8, "fps": 14.0, "loop": False, "span": (0.02, 0.96)},
    "ultimate": {"frames": 10, "fps": 12.0, "loop": False, "span": (0.02, 0.96)},
    "hurt": {"frames": 6, "fps": 14.0, "loop": False, "span": (0.02, 0.95)},
}

# Exact visual facing per class/action (-1 = facing left in raw MP4, +1 = facing right in raw MP4)
NATURAL_FACING: dict[str, dict[str, int]] = {
    "knight": {"idle": -1, "move": -1, "attack": 1, "skill": 1, "ultimate": -1, "hurt": -1},
    "mage": {"idle": 1, "move": -1, "attack": -1, "skill": -1, "ultimate": 1, "hurt": -1},
    "archer": {"idle": -1, "move": -1, "attack": 1, "skill": -1, "ultimate": 1, "hurt": -1},
    "assassin": {"idle": -1, "move": -1, "attack": 1, "skill": -1, "ultimate": -1, "hurt": 1},
    "priest": {"idle": -1, "move": -1, "attack": 1, "skill": 1, "ultimate": 1, "hurt": -1},
    "ninja": {"idle": -1, "move": -1, "attack": -1, "skill": -1, "ultimate": -1, "hurt": -1},
}

TARGET_IDLE_HEIGHT = 288  # Strictly inside 256px~320px target range
MAX_ACTION_HEIGHT = 316   # Clamped within 256px~320px
MAX_WEBGL_SHEET_WIDTH = 4096
HERO_WORLD_HEIGHT_M = 2.48  # Matches M2 Hero world height so scale fits the 3D zones cleanly


def ensure_mp4s_downloaded(input_dir: Path, drive_folder_id: str) -> None:
    input_dir.mkdir(parents=True, exist_ok=True)
    needed = [f"{drive_name}_{act}.mp4" for _, drive_name in CLASSES for act in ACTION_SPECS]
    missing = [name for name in needed if not (input_dir / name).exists()]
    if not missing:
        return

    print(f"[import_m4_heroes] Fetching {len(missing)} MP4 files from Drive folder {drive_folder_id}...")
    ls_proc = subprocess.run(
        ["gdrive", "readonly", "ls", drive_folder_id, "--json"],
        capture_output=True,
        text=True,
        check=True,
    )
    id_by_name = {
        x["name"]: x["id"]
        for x in json.loads(ls_proc.stdout)
        if isinstance(x, dict) and "name" in x and "id" in x
    }

    def fetch_one(fname: str) -> None:
        fid = id_by_name.get(fname)
        if not fid:
            raise FileNotFoundError(f"Missing {fname} in Google Drive folder {drive_folder_id}")
        subprocess.run(
            ["gdrive", "readonly", "download", fid, "--out", str(input_dir / fname)],
            capture_output=True,
            text=True,
            check=True,
        )

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(fetch_one, missing))


def probe_video_stream(mp4_path: Path) -> tuple[int, int, int, float]:
    pr = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,nb_frames,duration",
            "-of",
            "json",
            str(mp4_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    st = json.loads(pr.stdout)["streams"][0]
    w = int(st["width"])
    h = int(st["height"])
    nb_frames = int(st.get("nb_frames") or 0)
    duration = float(st.get("duration") or 0.0)
    return w, h, nb_frames, duration


def decode_uniform_frames(mp4_path: Path, count: int, span: tuple[float, float], loop: bool) -> list[np.ndarray]:
    w, h, nb_frames, duration = probe_video_stream(mp4_path)
    cmd = ["ffmpeg", "-v", "error", "-i", str(mp4_path), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    frame_bytes = w * h * 3
    total = len(raw) // frame_bytes
    if total <= 0:
        raise RuntimeError(f"Failed to decode any frames from {mp4_path} (nb={nb_frames}, dur={duration})")

    all_frames = np.frombuffer(raw[: total * frame_bytes], dtype=np.uint8).reshape((total, h, w, 3))
    i0 = max(0, int(round(total * span[0])))
    i1 = min(total - 1, max(i0 + 1, int(round((total - 1) * span[1]))))
    if loop:
        indices = np.linspace(i0, i1, count, endpoint=False).round().astype(int)
    else:
        indices = np.linspace(i0, i1, count, endpoint=True).round().astype(int)
    indices = np.clip(indices, 0, total - 1)
    return [all_frames[idx].copy() for idx in indices]


def detect_corner_background(frames: list[np.ndarray]) -> tuple[np.ndarray, float]:
    """
    Samples the four 12x12 corners + 2px borders across sampled frames to estimate median
    background color and per-channel spread.
    """
    samples = []
    for arr in frames:
        h, w, _ = arr.shape
        cs = 12
        tl = arr[0:cs, 0:cs].reshape(-1, 3)
        tr = arr[0:cs, w - cs : w].reshape(-1, 3)
        bl = arr[h - cs : h, 0:cs].reshape(-1, 3)
        br = arr[h - cs : h, w - cs : w].reshape(-1, 3)
        samples.append(np.concatenate([tl, tr, bl, br], axis=0))
    all_c = np.concatenate(samples, axis=0)
    # Pick the brightest coherent corner quantile when ultimates spill glow into corners
    luma = all_c.mean(axis=1)
    bright_mask = luma >= np.percentile(luma, 55)
    bg_rgb = np.median(all_c[bright_mask], axis=0).astype(np.float32)
    if np.min(bg_rgb) >= 242:
        bg_rgb = np.array([255.0, 255.0, 255.0], dtype=np.float32)
    std_val = float(np.std(all_c[bright_mask]))
    return bg_rgb, std_val


def fast_border_floodfill(cand: np.ndarray) -> np.ndarray:
    """Exact 4-connected scanline flood-fill seeded from all canvas border True pixels (~40-70ms on 544x544)."""
    h, w = cand.shape
    c_list = cand.tolist()
    b_list = [[False] * w for _ in range(h)]
    stack: list[tuple[int, int]] = []

    for x in range(w):
        if c_list[0][x]:
            stack.append((0, x))
        if c_list[h - 1][x]:
            stack.append((h - 1, x))
    for y in range(1, h - 1):
        if c_list[y][0]:
            stack.append((y, 0))
        if c_list[y][w - 1]:
            stack.append((y, w - 1))

    while stack:
        y, sx = stack.pop()
        if b_list[y][sx]:
            continue
        cr = c_list[y]
        br = b_list[y]
        x0 = sx
        while x0 > 0 and cr[x0 - 1] and not br[x0 - 1]:
            x0 -= 1
        x1 = sx
        while x1 + 1 < w and cr[x1 + 1] and not br[x1 + 1]:
            x1 += 1
        br[x0 : x1 + 1] = [True] * (x1 - x0 + 1)
        for ny in (y - 1, y + 1):
            if 0 <= ny < h:
                ncr = c_list[ny]
                nbr = b_list[ny]
                in_span = False
                for x in range(x0, x1 + 1):
                    if ncr[x] and not nbr[x]:
                        if not in_span:
                            stack.append((ny, x))
                            in_span = True
                    else:
                        in_span = False

    return np.array(b_list, dtype=bool)


def remove_bg_antihalo_fast(rgb: np.ndarray, bg_rgb: np.ndarray, is_fx_heavy: bool = False) -> np.ndarray:
    """
    Fast NumPy + border Flood-Fill anti-halo background removal:
    1. Auto-uses detected 4-corner background RGB.
    2. Computes flood-filled exterior background mask + guarded enclosed hole knockout
       (protecting white robes/hair/eyes inside central body box).
    3. Multi-ring boundary smooth alpha feathering + white/bg color decontamination.
    4. Soft radial edge vignette fade ONLY on outer border where glow touches edges,
       preventing square card cutoffs on full-frame ultimates.
    5. 6-pass RGB edge color bleeding into transparent pixels.
    """
    h, w, _ = rgb.shape
    n = w * h
    rf = rgb.astype(np.float32)

    diff_max = np.max(np.abs(rf - bg_rgb[None, None, :]), axis=2)
    chroma = np.max(rf, axis=2) - np.min(rf, axis=2)
    luma = np.mean(rf, axis=2)

    is_white_bg = float(np.min(bg_rgb)) >= 240.0
    if is_white_bg:
        cand = (diff_max <= 21.0) & (chroma <= 18.0)
        strict_bg = (diff_max <= 12.0) & (chroma <= 10.0)
    else:
        cand = (diff_max <= 26.0) & (chroma <= 24.0)
        strict_bg = (diff_max <= 14.0) & (chroma <= 14.0)

    # Check if outer edge has soft radiant glow filling border (e.g. Archer/Knight ultimate climax)
    border_pix = np.concatenate([cand[0, :], cand[-1, :], cand[:, 0], cand[:, -1]])
    border_bg_frac = float(np.mean(border_pix))

    bg_arr = fast_border_floodfill(cand)

    if border_bg_frac < 0.60:
        grad = np.maximum(
            np.max(np.abs(np.diff(rf, axis=1, prepend=rf[:, :1])), axis=2),
            np.max(np.abs(np.diff(rf, axis=0, prepend=rf[:1, :])), axis=2),
        )
        yy_g, xx_g = np.mgrid[0:h, 0:w]
        top_bg = np.median(rf[:6, :, :].reshape(-1, 3), axis=0)
        bot_bg = np.median(rf[-6:, :, :].reshape(-1, 3), axis=0)
        left_bg = np.median(rf[:, :6, :].reshape(-1, 3), axis=0)
        right_bg = np.median(rf[:, -6:, :].reshape(-1, 3), axis=0)
        wt = 1.0 / (yy_g.astype(np.float32) + 8.0)
        wb = 1.0 / ((h - 1 - yy_g).astype(np.float32) + 8.0)
        wl = 1.0 / (xx_g.astype(np.float32) + 8.0)
        wr = 1.0 / ((w - 1 - xx_g).astype(np.float32) + 8.0)
        wsum = (wt + wb + wl + wr)[:, :, None]
        local_bg = (
            wt[:, :, None] * top_bg
            + wb[:, :, None] * bot_bg
            + wl[:, :, None] * left_bg
            + wr[:, :, None] * right_bg
        ) / wsum
        in_core_guard = (xx_g >= 0.34 * w) & (xx_g <= 0.66 * w) & (yy_g >= 0.20 * h) & (yy_g <= 0.86 * h)
        local_cand = (np.max(np.abs(rf - local_bg), axis=2) <= 28.0) & (grad <= 18.0) & (~in_core_guard)
        bg_arr = bg_arr | fast_border_floodfill(local_cand)

    # Guarded sparse enclosed hole removal (only inspects strict_bg pixels not yet marked exterior)
    hole_seeds = np.flatnonzero(strict_bg.ravel() & (~bg_arr.ravel()))
    if len(hole_seeds) > 0:
        cand_flat = cand.ravel()
        luma_flat = luma.ravel()
        chroma_flat = chroma.ravel()
        diff_flat = diff_max.ravel()
        bg_mask = bytearray(bg_arr.ravel().astype(np.uint8))
        vis = bytearray(n)
        q: deque[int] = deque()

        for start in hole_seeds:
            s_idx = int(start)
            if bg_mask[s_idx] or vis[s_idx]:
                continue
            comp: list[int] = []
            tot_e = 0
            edge_ok = 0
            diff_sum = 0.0
            cx_sum = 0.0
            cy_sum = 0.0
            vis[s_idx] = 1
            q.append(s_idx)
            while q:
                idx = q.popleft()
                comp.append(idx)
                x = idx % w
                y = idx // w
                cx_sum += x
                cy_sum += y
                diff_sum += float(diff_flat[idx])
                if x > 0:
                    ni = idx - 1
                    if cand_flat[ni] and not bg_mask[ni]:
                        if not vis[ni]:
                            vis[ni] = 1
                            q.append(ni)
                    elif not bg_mask[ni]:
                        tot_e += 1
                        if luma_flat[ni] < 185.0 or (is_fx_heavy and chroma_flat[ni] >= 30.0):
                            edge_ok += 1
                if x + 1 < w:
                    ni = idx + 1
                    if cand_flat[ni] and not bg_mask[ni]:
                        if not vis[ni]:
                            vis[ni] = 1
                            q.append(ni)
                    elif not bg_mask[ni]:
                        tot_e += 1
                        if luma_flat[ni] < 185.0 or (is_fx_heavy and chroma_flat[ni] >= 30.0):
                            edge_ok += 1
                if y > 0:
                    ni = idx - w
                    if cand_flat[ni] and not bg_mask[ni]:
                        if not vis[ni]:
                            vis[ni] = 1
                            q.append(ni)
                    elif not bg_mask[ni]:
                        tot_e += 1
                        if luma_flat[ni] < 185.0 or (is_fx_heavy and chroma_flat[ni] >= 30.0):
                            edge_ok += 1
                if y + 1 < h:
                    ni = idx + w
                    if cand_flat[ni] and not bg_mask[ni]:
                        if not vis[ni]:
                            vis[ni] = 1
                            q.append(ni)
                    elif not bg_mask[ni]:
                        tot_e += 1
                        if luma_flat[ni] < 185.0 or (is_fx_heavy and chroma_flat[ni] >= 30.0):
                            edge_ok += 1

            n_comp = len(comp)
            if n_comp >= 52 and tot_e > 0:
                nx_c = (cx_sum / n_comp) / w
                ny_c = (cy_sum / n_comp) / h
                in_core_body = (0.31 <= nx_c <= 0.69) and (0.14 <= ny_c <= 0.72)
                if not in_core_body and (diff_sum / n_comp) <= 10.5 and (edge_ok / tot_e) >= 0.30:
                    for cidx in comp:
                        bg_mask[cidx] = 1

        bg_arr = np.frombuffer(bg_mask, dtype=np.uint8).reshape((h, w)) > 0

    # Distance rings (ring1, ring2, ring3) around exterior background using fast NumPy shifts
    dil1 = bg_arr.copy()
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1)):
        src = bg_arr[
            max(0, -dy) : h - max(0, dy),
            max(0, -dx) : w - max(0, dx),
        ]
        dil1[
            max(0, dy) : h - max(0, -dy),
            max(0, dx) : w - max(0, -dx),
        ] |= src
    ring1 = dil1 & (~bg_arr)

    dil2 = dil1.copy()
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1)):
        src = dil1[
            max(0, -dy) : h - max(0, dy),
            max(0, -dx) : w - max(0, dx),
        ]
        dil2[
            max(0, dy) : h - max(0, -dy),
            max(0, dx) : w - max(0, -dx),
        ] |= src
    ring2 = dil2 & (~dil1)

    alpha = np.where(bg_arr, 0.0, 1.0).astype(np.float32)

    # Anti-halo alpha ramp & color decontamination on ring1 / ring2
    strength = np.maximum(diff_max, chroma * 2.05)
    t = np.clip((strength - 16.0) / 118.0, 0.0, 1.0)
    ramp = t * t * (3.0 - 2.0 * t)

    alpha = np.where(ring1, np.where(strength < 24.0, 0.0, ramp), alpha)
    alpha = np.where(ring2, np.maximum(ramp, 0.64), alpha)

    # Smooth elliptical aura vignette when full-bleed FX touches frame edges so ActorShader never draws square cards
    rem_border = float(
        np.mean(
            np.concatenate(
                [alpha[0, :] > 0.3, alpha[-1, :] > 0.3, alpha[:, 0] > 0.3, alpha[:, -1] > 0.3]
            )
        )
    )
    if rem_border > 0.08:
        yy, xx = np.mgrid[0:h, 0:w]
        nx = (xx.astype(np.float32) - 0.5 * w) / (0.46 * w)
        ny = (yy.astype(np.float32) - 0.52 * h) / (0.47 * h)
        rad = np.hypot(nx, ny)
        vignette = np.clip((1.0 - rad) / 0.22, 0.0, 1.0)
        edge_dist = np.minimum(
            np.minimum(xx, w - 1 - xx),
            np.minimum(yy, h - 1 - yy),
        ).astype(np.float32)
        in_foot_col = (np.abs(nx) < 0.35) & (yy > 0.82 * h)
        margin_fade = np.where(
            in_foot_col,
            np.clip(edge_dist / 4.0, 0.0, 1.0),
            np.clip(edge_dist / 14.0, 0.0, 1.0),
        )
        alpha = np.minimum(alpha, np.minimum(vignette, margin_fade))

    # Unmix bg color on semi-transparent edge boundary pixels
    boundary = (alpha > 0.01) & (alpha < 0.99)
    denom = np.maximum(alpha, 0.16)[:, :, None]
    unmixed = np.clip((rf - (1.0 - alpha[:, :, None]) * bg_rgb[None, None, :]) / denom, 0.0, 255.0)
    out_rgb = np.where(boundary[:, :, None], unmixed, rf)

    # 6-pass NumPy RGB Edge Color Bleeding into transparent pixels (alpha == 0)
    valid = alpha >= 0.42
    cur_rgb = out_rgb.copy()
    cur_rgb[~valid] = 0.0
    offsets = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1)]
    for _ in range(6):
        unfilled = ~valid
        if not np.any(unfilled):
            break
        acc_rgb = np.zeros_like(cur_rgb)
        acc_cnt = np.zeros((h, w), dtype=np.float32)
        for dy, dx in offsets:
            y_s0, y_s1 = max(0, -dy), min(h, h - dy)
            x_s0, x_s1 = max(0, -dx), min(w, w - dx)
            y_d0, y_d1 = max(0, dy), min(h, h + dy)
            x_d0, x_d1 = max(0, dx), min(w, w + dx)
            m = valid[y_s0:y_s1, x_s0:x_s1]
            acc_rgb[y_d0:y_d1, x_d0:x_d1][m] += cur_rgb[y_s0:y_s1, x_s0:x_s1][m]
            acc_cnt[y_d0:y_d1, x_d0:x_d1][m] += 1.0
        newly = unfilled & (acc_cnt > 0.0)
        if not np.any(newly):
            break
        cur_rgb[newly] = acc_rgb[newly] / acc_cnt[newly, None]
        valid[newly] = True

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[:, :, :3] = np.clip(np.where(alpha[:, :, None] > 0.01, out_rgb, cur_rgb), 0.0, 255.0).astype(np.uint8)
    out[:, :, 3] = np.clip(alpha * 255.0, 0.0, 255.0).astype(np.uint8)
    return out


def analyze_frame_metrics(rgba: np.ndarray) -> tuple[int, int, int, int, float]:
    """Returns (minx, miny, maxx, maxy, foot_centroid_x) using opaque foreground >= 64."""
    alpha = rgba[:, :, 3]
    ys, xs = np.where(alpha >= 64)
    if len(xs) == 0:
        h, w = alpha.shape
        return 0, 0, w - 1, h - 1, w * 0.5
    minx, maxx = int(xs.min()), int(xs.max())
    miny, maxy = int(ys.min()), int(ys.max())

    # Lower 28% high-alpha solid body/boots band anchors horizontal u=0.5 cleanly
    band_y0 = max(miny, maxy - max(16, int((maxy - miny) * 0.28)))
    sub_a = alpha[band_y0 : maxy + 1, minx : maxx + 1]
    sy, sx = np.where(sub_a >= 190)
    if len(sx) > 25:
        rgb_band = rgba[band_y0 : maxy + 1, minx : maxx + 1, :3].astype(np.float32)
        # Mildly downweight bright glowing spell aura so character's boots anchor X
        bright_aura = (np.max(rgb_band[sy, sx], axis=1) > 235) & (
            (np.max(rgb_band[sy, sx], axis=1) - np.min(rgb_band[sy, sx], axis=1)) > 35
        )
        wts = np.where(bright_aura, 0.25, 1.0)
        foot_cx = float(minx + np.sum(sx * wts) / np.sum(wts))
    else:
        foot_cx = 0.5 * (minx + maxx)
    return minx, miny, maxx, maxy, foot_cx


def build_bust_avatar(idle_frame: np.ndarray, size: int = 88) -> Image.Image:
    """Crops clean upper-body / head portrait from idle frame 0 into a crisp RGBA avatar."""
    minx, miny, maxx, maxy, _ = analyze_frame_metrics(idle_frame)
    bh = maxy - miny + 1
    bw = maxx - minx + 1
    cx = 0.5 * (minx + maxx)
    span = max(int(bh * 0.54), int(bw * 0.72))
    x0 = max(0, int(round(cx - span * 0.5)))
    y0 = max(0, miny - int(bh * 0.04))
    x1 = min(idle_frame.shape[1], x0 + span)
    y1 = min(idle_frame.shape[0], y0 + span)
    crop = Image.fromarray(idle_frame[y0:y1, x0:x1], mode="RGBA")
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    crop.thumbnail((size - 4, size - 4), Image.Resampling.LANCZOS)
    px = (size - crop.width) // 2
    py = size - 2 - crop.height
    out.alpha_composite(crop, (px, max(2, py)))
    return out


def pack_action_sheet(
    cutout_frames: list[np.ndarray],
    class_px_scale: float,
    out_png: Path,
) -> dict[str, int | float]:
    metrics = [analyze_frame_metrics(fr) for fr in cutout_frames]
    half_ext = max(
        max(cx - minx, maxx - cx)
        for (minx, _, maxx, _, cx) in metrics
    )
    ground_y = max(maxy for (_, _, _, maxy, _) in metrics)
    top_y = min(miny for (_, miny, _, _, _) in metrics)

    src_cell_w = int(math.ceil(half_ext * 2)) + 16
    src_cell_h = (ground_y - top_y + 1) + 14

    target_w = max(64, int(round(src_cell_w * class_px_scale)))
    target_h = max(256, min(MAX_ACTION_HEIGHT, int(round(src_cell_h * class_px_scale))))
    scale_eff = target_h / float(src_cell_h)
    target_w = max(64, int(round(src_cell_w * scale_eff)))

    # Enforce horizontal strip max width <= 4096px for mobile WebGL texture limits
    if target_w * len(cutout_frames) > MAX_WEBGL_SHEET_WIDTH:
        ratio = MAX_WEBGL_SHEET_WIDTH / float(target_w * len(cutout_frames))
        target_w = max(48, int(math.floor(target_w * ratio)))
        target_h = max(256, min(MAX_ACTION_HEIGHT, int(math.round(target_h * ratio)) if hasattr(math, "round") else int(round(target_h * ratio))))

    sheet = Image.new("RGBA", (target_w * len(cutout_frames), target_h), (0, 0, 0, 0))
    cell_scale_x = target_w / float(src_cell_w)
    cell_scale_y = target_h / float(src_cell_h)
    uni_scale = min(cell_scale_x, cell_scale_y)

    for idx, (arr, (minx, miny, maxx, maxy, cx)) in enumerate(zip(cutout_frames, metrics)):
        crop = arr[miny : maxy + 1, minx : maxx + 1]
        pil_crop = Image.fromarray(crop, mode="RGBA")
        nw = max(4, int(round(pil_crop.width * uni_scale)))
        nh = max(4, int(round(pil_crop.height * uni_scale)))
        pil_resized = pil_crop.resize((nw, nh), Image.Resampling.LANCZOS)

        # Anchor horizontally by lower-body foot pivot `cx` -> exact cell horizontal center `target_w/2`
        dx = int(round(target_w * 0.5 - (cx - minx) * uni_scale))
        # Anchor vertically so grounded foot line maps to `target_h - 2`, preserving jump height!
        bottom_offset = int(round((ground_y - maxy) * uni_scale))
        dy = target_h - 2 - nh - bottom_offset

        cell = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
        cell.paste(pil_resized, (dx, max(1, dy)))
        sheet.paste(cell, (idx * target_w, 0))

    # Re-bleed RGB once along cell alpha borders after LANCZOS downscale
    sh_arr = np.array(sheet, dtype=np.uint8)
    alpha_full = sh_arr[:, :, 3]
    valid = alpha_full >= 88
    cur = sh_arr[:, :, :3].astype(np.float32)
    cur[~valid] = 0.0
    sh_h, sh_w = alpha_full.shape
    for _ in range(3):
        unfilled = ~valid
        if not np.any(unfilled):
            break
        acc_rgb = np.zeros_like(cur)
        acc_cnt = np.zeros((sh_h, sh_w), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            y_s0, y_s1 = max(0, -dy), min(sh_h, sh_h - dy)
            x_s0, x_s1 = max(0, -dx), min(sh_w, sh_w - dx)
            y_d0, y_d1 = max(0, dy), min(sh_h, sh_h + dy)
            x_d0, x_d1 = max(0, dx), min(sh_w, sh_w + dx)
            m = valid[y_s0:y_s1, x_s0:x_s1]
            acc_rgb[y_d0:y_d1, x_d0:x_d1][m] += cur[y_s0:y_s1, x_s0:x_s1][m]
            acc_cnt[y_d0:y_d1, x_d0:x_d1][m] += 1.0
        newly = unfilled & (acc_cnt > 0)
        if not np.any(newly):
            break
        cur[newly] = acc_rgb[newly] / acc_cnt[newly, None]
        valid[newly] = True
    sh_arr[:, :, :3] = np.clip(np.where(alpha_full[:, :, None] > 4, sh_arr[:, :, :3], cur), 0, 255).astype(np.uint8)

    Image.fromarray(sh_arr, mode="RGBA").save(out_png, optimize=True)
    return {
        "frames": len(cutout_frames),
        "frameWidth": target_w,
        "frameHeight": target_h,
        "sheetWidth": target_w * len(cutout_frames),
        "sheetHeight": target_h,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert 6-Class MP4 action videos into 3D sprite sheets.")
    parser.add_argument("--input-dir", type=Path, default=Path("assets_raw/m4_heroes"))
    parser.add_argument("--output-dir", type=Path, default=Path("public/assets/heroes"))
    parser.add_argument("--drive-folder-id", type=str, default=DEFAULT_GDRIVE_FOLDER_ID)
    parser.add_argument("--qa-path", type=Path, default=Path("/tmp/m4_heroes_qa.png"))
    args = parser.parse_args()

    ensure_mp4s_downloaded(args.input_dir, args.drive_folder_id)
    args.output_dir.mkdir(parents=True, exist_ok=True)

    manifest_classes: dict[str, Any] = {}
    qa_tiles: list[tuple[str, Image.Image]] = []
    total_bytes = 0

    for class_id, drive_name in CLASSES:
        print(f"\n[Class: {class_id} ({drive_name})]")
        action_cutouts: dict[str, list[np.ndarray]] = {}

        for action, spec in ACTION_SPECS.items():
            mp4_path = args.input_dir / f"{drive_name}_{action}.mp4"
            raw_frames = decode_uniform_frames(mp4_path, spec["frames"], spec["span"], spec["loop"])
            bg_rgb, _ = detect_corner_background(raw_frames)
            is_fx_heavy = action in ("skill", "ultimate", "attack")
            cut_frames = [remove_bg_antihalo_fast(fr, bg_rgb, is_fx_heavy=is_fx_heavy) for fr in raw_frames]
            action_cutouts[action] = cut_frames

        # Anchor scale to this class's idle posture so body size == 2.48m at TARGET_IDLE_HEIGHT (288px)
        idle_metrics = [analyze_frame_metrics(fr) for fr in action_cutouts["idle"]]
        idle_top = min(m[1] for m in idle_metrics)
        idle_bot = max(m[3] for m in idle_metrics)
        idle_src_h = (idle_bot - idle_top + 1) + 14
        class_px_scale = TARGET_IDLE_HEIGHT / float(idle_src_h)
        px_per_meter = TARGET_IDLE_HEIGHT / HERO_WORLD_HEIGHT_M

        # Generate crisp 88x88 bust avatar from idle frame 0
        avatar_img = build_bust_avatar(action_cutouts["idle"][0], size=88)
        avatar_out = args.output_dir / f"{class_id}_avatar.png"
        avatar_img.save(avatar_out, optimize=True)
        total_bytes += avatar_out.stat().st_size

        actions_manifest: dict[str, Any] = {}
        for action, spec in ACTION_SPECS.items():
            out_png = args.output_dir / f"{class_id}_{action}.png"
            packed = pack_action_sheet(action_cutouts[action], class_px_scale, out_png)
            fsize = out_png.stat().st_size
            total_bytes += fsize
            fw = int(packed["frameWidth"])
            fh = int(packed["frameHeight"])
            world_w = round(fw / px_per_meter, 3)
            world_h = round(fh / px_per_meter, 3)
            nfacing = NATURAL_FACING[class_id][action]

            actions_manifest[action] = {
                "url": f"./assets/heroes/{class_id}_{action}.png",
                "frames": packed["frames"],
                "frameWidth": fw,
                "frameHeight": fh,
                "sheetWidth": packed["sheetWidth"],
                "sheetHeight": packed["sheetHeight"],
                "fps": spec["fps"],
                "loop": spec["loop"],
                "worldWidth": world_w,
                "worldHeight": world_h,
                "naturalFacing": nfacing,
                "pivot": [0.5, 1.0],
            }
            print(
                f"  [{action:8s}] {packed['frames']:2d}f  cell={fw:3d}x{fh:3d}  "
                f"sheet={packed['sheetWidth']:4d}x{packed['sheetHeight']:3d}  "
                f"world={world_w:.2f}x{world_h:.2f}m  facing={nfacing:+d}  {fsize//1024:4d}KB"
            )

            # Grab middle frame for dual-backdrop QA sheet
            sh_img = Image.open(out_png)
            mid_i = packed["frames"] // 2
            qa_crop = sh_img.crop((mid_i * fw, 0, (mid_i + 1) * fw, fh))
            qa_tiles.append((f"{class_id}_{action} ({packed['frames']}f f:{nfacing:+d})", qa_crop))

        manifest_classes[class_id] = {
            "id": class_id,
            "avatarUrl": f"./assets/heroes/{class_id}_avatar.png",
            "naturalFacing": NATURAL_FACING[class_id]["idle"],
            "actions": actions_manifest,
        }

    manifest = {
        "version": 1,
        "pivot": "bottom-center [0.5, 1.0]",
        "targetHeightRange": [256, 320],
        "totalClasses": len(CLASSES),
        "classes": manifest_classes,
    }
    manifest_path = args.output_dir / "heroes_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Build Dual-Backdrop QA Sheet (6 rows x 6 cols: dark slate left half, pastel grass right half)
    cols = 6
    rows = 6
    tw, th = 260, 290
    qa = Image.new("RGBA", (cols * tw, rows * th), (30, 41, 59, 255))
    draw = ImageDraw.Draw(qa)
    for idx, (label, sp) in enumerate(qa_tiles):
        r, c = idx // cols, idx % cols
        x0, y0 = c * tw, r * th
        draw.rectangle([x0, y0, x0 + tw // 2, y0 + th], fill=(26, 34, 52, 255))
        draw.rectangle([x0 + tw // 2, y0, x0 + tw, y0 + th], fill=(126, 200, 112, 255))
        draw.rectangle([x0, y0, x0 + tw - 1, y0 + th - 1], outline=(180, 196, 214, 255))

        base_y = y0 + th - 18
        sc = min((tw - 20) / sp.width, (th - 50) / sp.height)
        nw = max(1, int(round(sp.width * sc)))
        nh = max(1, int(round(sp.height * sc)))
        thumb = sp.resize((nw, nh), Image.Resampling.LANCZOS)
        cx = x0 + tw // 2
        qa.alpha_composite(thumb, (cx - nw // 2, base_y - nh))
        draw.line([(x0 + 10, base_y), (x0 + tw - 10, base_y)], fill=(254, 240, 138, 255), width=2)
        draw.ellipse([cx - 4, base_y - 4, cx + 4, base_y + 4], fill=(244, 63, 94, 255))
        draw.rectangle([x0 + 4, y0 + 4, x0 + tw - 4, y0 + 22], fill=(15, 23, 42, 215))
        draw.text((x0 + 8, y0 + 7), label, fill=(255, 255, 255, 255))

    qa.convert("RGB").save(args.qa_path)
    print(f"\n[import_m4_heroes] Wrote {manifest_path} | Total size: {total_bytes / (1024*1024):.2f} MB | QA: {args.qa_path}")


if __name__ == "__main__":
    main()
